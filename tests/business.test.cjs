const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { Prisma } = require('@prisma/client')

function loadTypeScript(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const module = { exports: {} }
  const localRequire = (name) => name in dependencies ? dependencies[name] : require(name)
  vm.runInThisContext(`(function(require, module, exports) { ${javascript}\n})`)(localRequire, module, module.exports)
  return module.exports
}

function createDatabase() {
  let state = {
    products: [
      { id: 'p1', distributorId: 'd1', active: true, name: 'Producto', stock: 5, costPrice: 4 },
      { id: 'p2', distributorId: 'd2', active: true, name: 'Ajeno', stock: 20, costPrice: 4 },
      { id: 'p3', distributorId: 'd1', active: true, name: 'Otro', stock: 1, costPrice: 4 },
    ],
    customers: [{ id: 'c1', distributorId: 'd1', active: true, creditBalance: 0 }],
    sales: [], movements: [], payments: [],
  }
  let conflicts = 0
  const db = {
    get state() { return state },
    set conflicts(value) { conflicts = value },
    async $transaction(work, options) {
      assert.equal(options.isolationLevel, 'Serializable')
      if (conflicts-- > 0) {
        throw new Prisma.PrismaClientKnownRequestError('conflict', { code: 'P2034', clientVersion: 'test' })
      }
      const draft = structuredClone(state)
      const matches = (object, where) => Object.entries(where).every(([key, value]) =>
        typeof value === 'object' && value !== null && 'in' in value
          ? value.in.includes(object[key])
          : object[key] === value)
      const model = (collection) => ({
        async findFirst({ where }) { return collection.find((entry) => matches(entry, where)) ?? null },
        async findMany({ where }) { return collection.filter((entry) => matches(entry, where)) },
        async updateMany({ where, data }) {
          const entries = collection.filter((entry) => matches(entry, where))
          entries.forEach((entry) => Object.assign(entry, data))
          return { count: entries.length }
        },
        async create({ data }) {
          const entry = { id: `id${collection.length + 1}`, ...data }
          collection.push(entry)
          return entry
        },
      })
      const tx = {
        product: model(draft.products),
        customer: model(draft.customers),
        sale: model(draft.sales),
        payment: model(draft.payments),
        inventoryMovement: model(draft.movements),
      }
      tx.sale.create = async ({ data }) => {
        const sale = {
          ...data, id: `s${draft.sales.length + 1}`,
          items: data.items.create,
          payments: data.payments ? [data.payments.create] : [],
        }
        draft.sales.push(sale)
        draft.payments.push(...sale.payments)
        return sale
      }
      const result = await work(tx)
      state = draft
      return result
    },
  }
  return db
}

function setup() {
  const db = createDatabase()
  const business = loadTypeScript('lib/business.ts', { '@/lib/db': { db } })
  return { db, ...business }
}

test('entradas y ajustes admiten diferencia o stock final sin permitir negativos', async () => {
  const { db, registerInventoryMovement } = setup()
  await registerInventoryMovement('d1', { productId: 'p1', type: 'IN', quantity: 2 })
  const adjustment = await registerInventoryMovement('d1', { productId: 'p1', type: 'ADJUSTMENT', mode: 'delta', quantity: -1 })
  const final = await registerInventoryMovement('d1', { productId: 'p1', type: 'ADJUSTMENT', mode: 'stock', quantity: 3 })
  assert.equal(adjustment.quantity, -1)
  assert.equal(final.quantity, -3)
  assert.equal(db.state.products[0].stock, 3)
  await assert.rejects(registerInventoryMovement('d1', { productId: 'p1', type: 'ADJUSTMENT', mode: 'delta', quantity: -4 }), /Inventario insuficiente/)
  assert.equal(db.state.products[0].stock, 3)
})

test('venta agrupa productos repetidos, registra salida y actualiza crédito y pagos', async () => {
  const { db, registerSale, registerPayment } = setup()
  const sale = await registerSale('d1', {
    customerId: 'c1',
    items: [{ productId: 'p1', quantity: 1, unitPrice: 10 }, { productId: 'p1', quantity: 2, unitPrice: 10 }],
    payment: { amount: 10, method: 'CASH' },
  })
  assert.equal(sale.status, 'PARTIAL')
  assert.equal(sale.pendingAmount, 20)
  assert.equal(sale.items[0].unitCost, 4)
  assert.equal(db.state.products[0].stock, 2)
  assert.equal(db.state.movements[0].quantity, 3)
  assert.equal(db.state.movements[0].type, 'OUT')
  assert.equal(db.state.customers[0].creditBalance, 20)
  const payment = await registerPayment('d1', { saleId: sale.id, amount: 20, method: 'TRANSFER' })
  assert.equal(payment.status, 'PAID')
  assert.equal(payment.pendingAmount, 0)
  assert.equal(db.state.sales[0].paidAmount, 30)
  assert.equal(db.state.customers[0].creditBalance, 0)
  await assert.rejects(registerPayment('d1', { saleId: sale.id, amount: 1, method: 'CASH' }), /no tiene saldo/)
})

test('venta sin pago queda a crédito; sobrepago no modifica datos', async () => {
  const { db, registerSale, registerPayment } = setup()
  const sale = await registerSale('d1', {
    customerId: 'c1', items: [{ productId: 'p1', quantity: 1, unitPrice: 10 }],
  })

  assert.equal(sale.status, 'CREDIT')
  await assert.rejects(registerPayment('d1', { saleId: sale.id, amount: 11, method: 'CASH' }), /supera el saldo/)
  assert.equal(db.state.customers[0].creditBalance, 10)
  assert.equal(db.state.sales[0].paidAmount, 0)
  assert.equal(db.state.payments.length, 0)
})

test('rechaza importes que perderían centavos antes de registrar la venta', async () => {
  const { db, registerSale } = setup()
  await assert.rejects(registerSale('d1', {
    items: [
      { productId: 'p1', quantity: 1, unitPrice: 90071992547409.9 },
      { productId: 'p1', quantity: 1, unitPrice: 0.01 },
    ],
  }), /precisión/)
  assert.equal(db.state.sales.length, 0)
  assert.equal(db.state.products[0].stock, 5)
})

test('consumidor final permite ventas y abonos sin mezclar saldos de clientes', async () => {
  const { db, registerSale, registerPayment } = setup()
  const sale = await registerSale('d1', {
    items: [{ productId: 'p1', quantity: 2, unitPrice: 10 }],
    payment: { amount: 5, method: 'CASH' },
  })
  assert.equal(sale.customerId, null)
  assert.equal(sale.status, 'PARTIAL')
  assert.equal(sale.pendingAmount, 15)
  assert.equal(sale.payments[0].customerId, null)
  assert.equal(db.state.products[0].stock, 3)
  assert.equal(db.state.customers[0].creditBalance, 0)
  await assert.rejects(registerPayment('d2', { saleId: sale.id, amount: 1, method: 'CASH' }), /Venta no encontrada/)
  const payment = await registerPayment('d1', { saleId: sale.id, amount: 15, method: 'CASH' })
  assert.equal(payment.status, 'PAID')
  assert.equal(payment.payment.customerId, null)
  assert.equal(db.state.customers[0].creditBalance, 0)
})

test('rechaza stock insuficiente y productos o ventas de otra distribuidora', async () => {
  const { db, registerSale, registerInventoryMovement, registerPayment } = setup()
  const input = { customerId: 'c1', items: [{ productId: 'p1', quantity: 6, unitPrice: 1 }] }
  await assert.rejects(registerSale('d1', input), /Inventario insuficiente/)
  await assert.rejects(registerSale('d1', { ...input, items: [{ ...input.items[0], productId: 'p2' }] }), /Producto no encontrado/)
  await assert.rejects(registerInventoryMovement('d1', { productId: 'p2', type: 'IN', quantity: 1 }), /Producto no encontrado/)
  const sale = await registerSale('d1', { ...input, items: [{ ...input.items[0], quantity: 1 }] })
  await assert.rejects(registerPayment('d2', { saleId: sale.id, amount: 1, method: 'CASH' }), /Venta no encontrada/)
  assert.equal(db.state.products[0].stock, 4)
  assert.equal(db.state.products[1].stock, 20)
})

test('revierte las primeras salidas si un producto posterior no tiene stock', async () => {
  const { db, registerSale } = setup()
  await assert.rejects(registerSale('d1', {
    customerId: 'c1',
    items: [
      { productId: 'p1', quantity: 2, unitPrice: 1 },
      { productId: 'p3', quantity: 2, unitPrice: 1 },
    ],
  }), /Inventario insuficiente/)
  assert.equal(db.state.products[0].stock, 5)
  assert.equal(db.state.movements.length, 0)
  assert.equal(db.state.sales.length, 0)
})

test('reintenta conflictos serializables y reporta conflictos persistentes', async () => {
  const { db, registerInventoryMovement } = setup()
  const input = { productId: 'p1', type: 'IN', quantity: 1 }
  db.conflicts = 2
  await registerInventoryMovement('d1', input)
  assert.equal(db.state.products[0].stock, 6)
  db.conflicts = 3
  await assert.rejects(registerInventoryMovement('d1', input), /conflicto/)
  assert.equal(db.state.products[0].stock, 6)
})

test('validadores rechazan importes inválidos, pago a crédito y distribuidora suministrada', () => {
  const { CreateSaleSchema, CreatePaymentSchema } = loadTypeScript('lib/validators/sale.ts')
  const sale = { customerId: 'c1', items: [{ productId: 'p1', quantity: 1, unitPrice: 1 }] }
  assert.equal(CreateSaleSchema.safeParse({ ...sale, distributorId: 'd2' }).success, false)
  assert.equal(CreateSaleSchema.safeParse({ items: sale.items }).success, true)
  assert.equal(CreateSaleSchema.safeParse({ ...sale, customerId: '' }).success, false)
  assert.equal(CreateSaleSchema.safeParse({ ...sale, payment: { amount: 0.001, method: 'CASH' } }).success, false)
  assert.equal(CreatePaymentSchema.safeParse({ saleId: 's1', amount: 1, method: 'CREDIT' }).success, false)
  assert.equal(CreatePaymentSchema.safeParse({ amount: 1, method: 'CASH' }).success, false)
})

test('la API exige usuario activo del tenant, JSON y datos validados', async () => {
  const { z } = require('zod')
  const { BusinessError } = setup()
  let auth = null
  let user = null
  let calls = 0
  const { postBusiness } = loadTypeScript('lib/api.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
    '@/lib/auth': { getActiveUser: async () => auth && user ? { id: 'u1', distributorId: 'd1', role: 'MANAGER', isSuperAdmin: false } : null },
    '@/lib/business': { BusinessError },
    '@/lib/permissions': loadTypeScript('lib/permissions.ts'),
  })
  const schema = z.object({ amount: z.number().positive() }).strict()
  const action = async (tenant, input) => { calls++; return { tenant, ...input } }
  const request = (body, type = 'application/json') => new Request('http://localhost/api', {
    method: 'POST', headers: { 'content-type': type }, body,
  })
  assert.equal((await postBusiness(request('{}'), schema, action)).status, 401)
  auth = { userId: 'u1', distributorId: 'd1' }
  assert.equal((await postBusiness(request('{}'), schema, action)).status, 401)
  user = { id: 'u1' }
  assert.equal((await postBusiness(request('{}', 'text/plain'), schema, action)).status, 415)
  assert.equal((await postBusiness(request('{'), schema, action)).status, 400)
  assert.equal((await postBusiness(request('{"amount":1,"distributorId":"d2"}'), schema, action)).status, 400)
  const result = await postBusiness(request('{"amount":1}'), schema, action)
  assert.equal(result.status, 201)
  assert.equal(result.body.data.tenant, 'd1')
  assert.equal(calls, 1)
})

test('vendedor solo consulta inventario y gerente puede operar su distribuidora', async () => {
  const { z } = require('zod')
  const { BusinessError } = setup()
  let user = { distributorId: 'd1', role: 'STAFF', isSuperAdmin: false }
  const { getBusiness, postBusiness } = loadTypeScript('lib/api.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
    '@/lib/auth': { getActiveUser: async () => user },
    '@/lib/business': { BusinessError },
    '@/lib/permissions': loadTypeScript('lib/permissions.ts'),
  })
  const request = () => new Request('http://localhost/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  const action = async (tenant) => tenant
  assert.equal((await getBusiness(action, 'inventory')).status, 200)
  assert.equal((await getBusiness(action)).status, 403)
  assert.equal((await postBusiness(request(), z.object({}), action)).status, 403)
  user = { ...user, role: 'MANAGER' }
  assert.equal((await getBusiness(action)).status, 200)
  assert.equal((await postBusiness(request(), z.object({}), action)).status, 201)
  user = { ...user, role: 'ADMIN' }
  assert.equal((await getBusiness(action)).status, 200)
})

test('el formulario de venta redondea por línea y valida pagos y stock acumulado', () => {
  const { calculateTotal, prepareSale } = loadTypeScript('lib/sale-form.ts')
  const products = [{ id: 'p1', name: 'Producto', unit: 'kg', stock: 3 }]
  const lines = [
    { key: 0, productId: 'p1', quantity: '0.5', unitPrice: '0.05' },
    { key: 1, productId: 'p1', quantity: '0.5', unitPrice: '0.05' },
  ]
  assert.equal(calculateTotal(lines).toString(), '0.06')
  const sale = prepareSale('c1', lines, '0.01', 'CASH', products)
  assert.deepEqual(sale.payment, { amount: 0.01, method: 'CASH' })
  assert.throws(() => prepareSale('c1', lines, '0.07', 'CASH', products), /superar el total/)
  assert.throws(() => prepareSale('c1', lines, '0.001', 'CASH', products), /hasta dos decimales/)
  assert.throws(() => prepareSale('c1', [{ ...lines[0], quantity: '2' }, { ...lines[1], quantity: '2' }], '0', 'CASH', products), /Inventario insuficiente/)
  assert.equal('payment' in prepareSale('c1', lines, '0', 'CASH', products), false)
  assert.equal('customerId' in prepareSale('', lines, '0', 'CASH', products), false)
})

test('el borrador de ticket conserva precios, subtotales y nombres largos sin cortar texto', () => {
  const { createReceipt } = loadTypeScript('lib/receipt.ts', {
    '@/lib/client-api': loadTypeScript('lib/client-api.ts'),
    '@/lib/sale-form': loadTypeScript('lib/sale-form.ts'),
  })
  const products = [{ id: 'p1', name: 'Pollo congelado presentación extra larga de 2 kilos', unit: 'kg', stock: 5 }]
  const line = { key: 0, productId: 'p1', quantity: '0.5', unitPrice: '0.05' }
  const ticket = createReceipt([line, { ...line, key: 1 }], products)
  assert.equal(ticket.total, 'TOTAL 0,06')
  assert.equal(ticket.rows.split('\n').filter((row) => row.trim() === '0,03').length, 2)
  assert.ok(ticket.rows.split('\n').every((row) => row.length <= 32))
  assert.match(ticket.rows, /0\.5 x 0,05/)
  assert.match(ticket.rows, /Pollo congelado presentacion/)
  assert.match(ticket.rows, /extra larga de 2 kilos/)
  assert.throws(() => createReceipt([], products), /Completa/)
  assert.throws(() => createReceipt([{ ...line, productId: '' }], products), /Selecciona/)
  assert.throws(() => createReceipt([{ ...line, unitPrice: '' }], products), /Completa/)
})

test('consultas de productos, clientes y ventas filtran por distribuidora activa', async () => {
  const calls = []
  const db = {
    product: { findMany: async (query) => { calls.push(query); return [] } },
    customer: { findMany: async (query) => { calls.push(query); return [] } },
    sale: { findMany: async (query) => { calls.push(query); return [] } },
  }
  const dependencies = {
    '@/lib/api': { getBusiness: (action) => action('tenant-activo') },
    '@/lib/db': { db },
    '@/lib/business': {},
    '@/lib/validators/product': {},
    '@/lib/validators/sale': {},
  }
  await loadTypeScript('app/api/products/route.ts', dependencies).GET()
  await loadTypeScript('app/api/customers/route.ts', dependencies).GET()
  await loadTypeScript('app/api/sales/route.ts', dependencies).GET()
  assert.deepEqual(calls[0].where, { distributorId: 'tenant-activo', active: true })
  assert.deepEqual(calls[1].where, { distributorId: 'tenant-activo', active: true })
  assert.deepEqual(calls[2].where, { distributorId: 'tenant-activo', OR: [{ customerId: null }, { customer: { distributorId: 'tenant-activo' } }] })
})

test('reporte de ventas valida período y consulta solo ventas no canceladas de la distribuidora', async () => {
  const { BusinessError } = setup()
  let query
  const { GET } = loadTypeScript('app/api/reports/sales/route.ts', {
    '@/lib/api': { getBusiness: (action) => action('d1') },
    '@/lib/business': { BusinessError },
    '@/lib/db': { db: { sale: { findMany: async (value) => { query = value; return [] } } } },
  })
  const request = (queryString) => new Request(`http://localhost/api/reports/sales${queryString}`)
  await assert.rejects(GET(request('')), /período es obligatorio/)
  await assert.rejects(GET(request('?start=invalid&end=2027-01-01')), /período debe ser válido/)
  await assert.rejects(GET(request('?start=2025-01-01&end=2027-01-01')), /período debe ser válido/)
  await GET(request('?start=2026-01-01T05:00:00Z&end=2027-01-01T05:00:00Z'))
  assert.deepEqual(query.where, {
    distributorId: 'd1',
    OR: [{ customerId: null }, { customer: { distributorId: 'd1' } }],
    status: { not: 'CANCELLED' },
    createdAt: { gte: new Date('2026-01-01T05:00:00Z'), lt: new Date('2027-01-01T05:00:00Z') },
  })
})

test('meses respetan calendario local, años, ventas canceladas y precisión; Excel contiene ventas del mes', async () => {
  const previous = process.env.TZ
  process.env.TZ = 'America/Bogota'
  try {
    const { yearPeriod, groupMonthlySales, formatMonthlyTotal, monthlySalesRows } = loadTypeScript('lib/monthly-sales.ts', { '@/lib/profit': loadTypeScript('lib/profit.ts') })
    assert.deepEqual(yearPeriod(2026), { start: '2026-01-01T05:00:00.000Z', end: '2027-01-01T05:00:00.000Z' })
    const sale = (id, createdAt, totalAmount, status = 'PAID') => ({
      id, createdAt, totalAmount, paidAmount: 0.1, status, customer: null,
      items: [{ quantity: 1, subtotal: totalAmount, unitCost: 0.05, product: { costPrice: 9 } }],
    })
    const sales = [
      sale('dec', '2027-01-01T04:59:59Z', 0.1),
      sale('dec2', '2026-12-10T12:00:00Z', 0.2, 'PARTIAL'),
      sale('jan', '2027-01-01T05:00:00Z', 9),
      sale('cancel', '2026-12-15T12:00:00Z', 20, 'CANCELLED'),
    ]
    const months = groupMonthlySales(sales, 2026)
    assert.equal(months[11].sales.length, 2)
    assert.equal(months[11].total.toString(), '0.3')
    assert.equal(formatMonthlyTotal(months[11].total), '0,30')
    assert.equal(months[11].profit.toString(), '0.2')
    assert.equal(months[11].estimated, false)
    assert.equal(formatMonthlyTotal(require('decimal.js')('-0.05')), '-0,05')
    assert.equal(months[0].sales.length, 0)
    const rows = monthlySalesRows(months[11].sales)
    assert.equal(rows.length, 3)
    assert.equal(rows[1][1], 'dec')
    assert.equal(rows[2][5], 0.1)
    const write = require('write-excel-file/universal-single-thread').default
    const bytes = await write(rows, { sheet: 'Ventas' }).toArrayBuffer()
    const files = require('fflate').unzipSync(new Uint8Array(bytes))
    const xml = new TextDecoder().decode(files['xl/worksheets/sheet1.xml'])
    const strings = new TextDecoder().decode(files['xl/sharedStrings.xml'])
    assert.match(xml, /dimension ref="A1:I3"/)
    assert.match(strings, /dec2/)
    assert.doesNotMatch(strings, /cancel/)
    assert.ok(files['[Content_Types].xml'])
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

test('validador de producto rechaza precios inválidos y distribuidora suministrada', () => {
  const { CreateProductSchema } = loadTypeScript('lib/validators/product.ts')
  const product = { sku: 'A', name: 'Producto', unit: 'kg', costPrice: 1.25, salePrice: 2 }
  assert.equal(CreateProductSchema.safeParse(product).success, true)
  assert.equal(CreateProductSchema.safeParse({ ...product, salePrice: 1.001 }).success, false)
  assert.equal(CreateProductSchema.safeParse({ ...product, costPrice: -1 }).success, false)
  assert.equal(CreateProductSchema.safeParse({ ...product, distributorId: 'otra' }).success, false)
})

test('editar precios conserva los demás datos y exige permisos y producto activo de la distribuidora', async () => {
  const { BusinessError } = setup()
  let user = { distributorId: 'd1', role: 'MANAGER', isSuperAdmin: false }
  const products = [
    { id: 'p1', distributorId: 'd1', active: true, stock: 7, name: 'Producto', costPrice: 1, salePrice: 2 },
    { id: 'p2', distributorId: 'd2', active: true, stock: 3, costPrice: 1, salePrice: 2 },
    { id: 'p3', distributorId: 'd1', active: false, stock: 2, costPrice: 1, salePrice: 2 },
  ]
  const db = { product: { updateMany: async ({ where, data }) => {
    const matches = products.filter((p) => Object.entries(where).every(([key, value]) => p[key] === value))
    matches.forEach((p) => Object.assign(p, data))
    return { count: matches.length }
  } } }
  const api = loadTypeScript('lib/api.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
    '@/lib/auth': { getActiveUser: async () => user },
    '@/lib/business': { BusinessError },
    '@/lib/permissions': loadTypeScript('lib/permissions.ts'),
  })
  const { POST } = loadTypeScript('app/api/products/[id]/prices/route.ts', {
    '@/lib/api': api, '@/lib/business': { BusinessError }, '@/lib/db': { db },
    '@/lib/validators/product': loadTypeScript('lib/validators/product.ts'),
  })
  const request = (id, body) => POST(new Request('http://localhost/api', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) })
  const prices = { costPrice: 1.25, salePrice: 3.5 }
  assert.equal((await request('p1', { ...prices, stock: 99 })).status, 400)
  assert.equal((await request('p1', { ...prices, salePrice: 0.001 })).status, 400)
  assert.equal((await request('p1', { costPrice: 1 })).status, 400)
  user = { ...user, role: 'STAFF' }
  assert.equal((await request('p1', prices)).status, 403)
  user = { ...user, role: 'MANAGER' }
  assert.equal((await request('p2', prices)).status, 404)
  assert.equal((await request('p3', prices)).status, 404)
  assert.equal((await request('missing', prices)).status, 404)
  assert.equal((await request('p1', prices)).status, 201)
  assert.deepEqual(products[0], { id: 'p1', distributorId: 'd1', active: true, stock: 7, name: 'Producto', ...prices })
  assert.equal(products[1].salePrice, 2)
  assert.equal(products[2].salePrice, 2)
})

test('la ganancia usa el costo guardado para ventas nuevas y estima las anteriores', () => {
  const { saleProfit } = loadTypeScript('lib/profit.ts')
  const product = { costPrice: 20 }
  const current = [{ quantity: 2, subtotal: 30, unitCost: 10, product }]
  const old = [{ quantity: 2, subtotal: 30, unitCost: null, product }]
  assert.equal(saleProfit(current).total.toString(), '10')
  assert.equal(saleProfit(current).estimated, false)
  assert.equal(saleProfit(old).total.toString(), '-10')
  assert.equal(saleProfit(old).estimated, true)
  product.costPrice = 25
  assert.equal(saleProfit(current).total.toString(), '10')
  assert.equal(saleProfit(old).total.toString(), '-20')
  assert.equal(saleProfit([{ quantity: 0.5, subtotal: 0.03, unitCost: 0.05, product }]).total.toString(), '0')
  const { groupMonthlySales, monthlySalesRows } = loadTypeScript('lib/monthly-sales.ts', { '@/lib/profit': { saleProfit } })
  const sale = { id: 'legacy', createdAt: new Date(2026, 11, 3).toISOString(), totalAmount: 30, paidAmount: 30, status: 'PAID', customer: null, items: old }
  const month = groupMonthlySales([sale], 2026)[11]
  assert.equal(month.estimated, true)
  assert.equal(month.profit.toString(), '-20')
  const row = monthlySalesRows([sale])[1]
  assert.equal(row[7], -20)
  assert.equal(row[8], 'Estimada: costo actual')
})

test('retirar producto exige permisos, distribuidora y stock cero sin borrar historial', async () => {
  const { BusinessError } = setup()
  let user = { distributorId: 'd1', role: 'MANAGER', isSuperAdmin: false }
  const products = [
    { id: 'p1', distributorId: 'd1', active: true, stock: 0 },
    { id: 'p2', distributorId: 'd1', active: true, stock: 2 },
    { id: 'p3', distributorId: 'd2', active: true, stock: 0 },
  ]
  const history = [{ productId: 'p1', saleId: 's1' }]
  const matches = (entry, where) => Object.entries(where).every(([key, value]) => entry[key] === value)
  const db = { product: {
    updateMany: async ({ where, data }) => {
      const entries = products.filter((p) => matches(p, where))
      entries.forEach((p) => Object.assign(p, data))
      return { count: entries.length }
    },
    findFirst: async ({ where }) => products.find((p) => matches(p, where)) ?? null,
  } }
  const api = loadTypeScript('lib/api.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
    '@/lib/auth': { getActiveUser: async () => user },
    '@/lib/business': { BusinessError },
    '@/lib/permissions': loadTypeScript('lib/permissions.ts'),
  })
  const { POST } = loadTypeScript('app/api/products/[id]/deactivate/route.ts', {
    '@/lib/api': api, '@/lib/business': { BusinessError }, '@/lib/db': { db },
  })
  const request = (id) => POST(new Request('http://localhost/api', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  }), { params: Promise.resolve({ id }) })
  user = { ...user, role: 'STAFF' }
  assert.equal((await request('p1')).status, 403)
  user = { ...user, role: 'MANAGER' }
  assert.equal((await request('p2')).status, 409)
  assert.equal((await request('p3')).status, 404)
  assert.equal((await request('p1')).status, 201)
  assert.equal((await request('p1')).status, 404)
  assert.equal(products[0].active, false)
  assert.equal(products[1].active, true)
  assert.deepEqual(history, [{ productId: 'p1', saleId: 's1' }])
})

test('el validador de movimientos admite ambas modalidades de ajuste', () => {
  const { CreateInventoryMovementSchema } = loadTypeScript('lib/validators/inventory.ts')
  assert.equal(CreateInventoryMovementSchema.safeParse({ productId: 'p1', type: 'IN', quantity: 1 }).success, true)
  assert.equal(CreateInventoryMovementSchema.safeParse({ productId: 'p1', type: 'ADJUSTMENT', mode: 'delta', quantity: -1 }).success, true)
  assert.equal(CreateInventoryMovementSchema.safeParse({ productId: 'p1', type: 'ADJUSTMENT', mode: 'stock', quantity: 0 }).success, true)
  assert.equal(CreateInventoryMovementSchema.safeParse({ productId: 'p1', type: 'ADJUSTMENT', mode: 'delta', quantity: 0 }).success, false)
})

test('cuentas pendientes excluyen saldos pagados y consultan solo la distribuidora', async () => {
  let query
  const { outstandingSales } = loadTypeScript('lib/accounts.ts', {
    '@/lib/db': { db: { sale: { findMany: async (input) => {
      query = input
      return [{ id: 's1', totalAmount: 10, paidAmount: 4 }, { id: 's2', totalAmount: 5, paidAmount: 5 }]
    } } } },
  })
  const result = await outstandingSales('d1')
  assert.deepEqual(result.map((sale) => sale.id), ['s1'])
  assert.deepEqual(query.where, { distributorId: 'd1', status: { not: 'CANCELLED' }, OR: [{ customerId: null }, { customer: { distributorId: 'd1' } }] })
})

test('resumen calcula el periodo, cartera total y agotados para la distribuidora', async () => {
  const calls = {}
  const inventory = [{ stock: 3, costPrice: new Prisma.Decimal('2.25') }, { stock: 0.5, costPrice: new Prisma.Decimal('0.10') }]
  const { BusinessError } = setup()
  const db = {
    sale: {
      aggregate: async (query) => { calls.sales = query; return { _sum: { totalAmount: 40 } } },
      findMany: async (query) => { calls.profits = query; return [{ items: [{ quantity: 2, subtotal: 40, unitCost: null, product: { costPrice: 5 } }] }] },
    },
    payment: { aggregate: async (query) => { calls.payments = query; return { _sum: { amount: 0.1 + 0.2 } } } },
    product: {
      count: async (query) => { calls.products = query; return 2 },
      findMany: async (query) => { calls.inventory = query; return inventory },
    },
  }
  const { GET } = loadTypeScript('app/api/summary/route.ts', {
    '@/lib/api': { getBusiness: (action) => action('d1') },
    '@/lib/accounts': { outstandingSales: async (id) => {
      assert.equal(id, 'd1')
      return [{ totalAmount: 10, paidAmount: 3 }, { totalAmount: 4, paidAmount: 2 }]
    } },
    '@/lib/business': { BusinessError },
    '@/lib/db': { db },
    '@/lib/profit': loadTypeScript('lib/profit.ts'),
  })
  const result = await GET(new Request('http://localhost/api/summary?start=2026-12-01T00:00:00Z&end=2026-12-10T00:00:00Z'))
  assert.equal(result.salesTotal.toString(), '40')
  assert.equal(result.collectedTotal.toString(), '0.3')
  assert.equal(result.pendingTotal.toString(), '9')
  assert.equal(result.outOfStock, 2)
  assert.equal(result.profitTotal.toString(), '30')
  assert.equal(result.profitEstimated, true)
  assert.equal(result.inventoryValue.toString(), '6.8')
  assert.deepEqual(calls.inventory, { where: { distributorId: 'd1', active: true }, select: { stock: true, costPrice: true } })
  assert.equal(calls.profits.where.distributorId, 'd1')
  assert.equal(calls.sales.where.distributorId, 'd1')
  assert.deepEqual(calls.sales.where.OR, [{ customerId: null }, { customer: { distributorId: 'd1' } }])
  assert.equal(calls.sales.where.status.not, 'CANCELLED')
  assert.equal(calls.sales.where.createdAt.gte.toISOString(), '2026-12-01T00:00:00.000Z')
  assert.equal(calls.payments.where.distributorId, 'd1')
  assert.equal(calls.payments.where.sale.distributorId, 'd1')
  assert.deepEqual(calls.payments.where.OR, [{ customerId: null }, { customer: { distributorId: 'd1' } }])
  assert.equal(calls.payments.where.paidAt.lt.toISOString(), '2026-12-10T00:00:00.000Z')
  assert.deepEqual(calls.products.where, { distributorId: 'd1', active: true, stock: { lte: 0 } })
  inventory[0].stock = 2
  const updated = await GET(new Request('http://localhost/api/summary?start=2026-12-01T00:00:00Z&end=2026-12-10T00:00:00Z'))
  assert.equal(updated.inventoryValue.toString(), '4.55')
  inventory.length = 0
  const empty = await GET(new Request('http://localhost/api/summary?start=2026-12-01T00:00:00Z&end=2026-12-10T00:00:00Z'))
  assert.equal(empty.inventoryValue.toString(), '0')
  await assert.rejects(GET(new Request('http://localhost/api/summary?start=2026-12-10&end=2026-12-01')), /período debe ser válido/)
})

test('el administrador inicial se crea una sola vez con contraseña protegida', async () => {
  const { createInitialAdmin } = await import('../scripts/bootstrap-admin.mjs')
  const bcrypt = require('bcryptjs')
  const state = { users: [], distributors: [] }
  const prisma = {
    async $transaction(action, options) {
      assert.equal(options.isolationLevel, 'Serializable')
      return action({
        user: {
          count: async () => state.users.length,
          create: async ({ data }) => { state.users.push(data); return { id: 'u1', email: data.email } },
        },
        distributor: {
          count: async () => state.distributors.length,
          create: async ({ data }) => { state.distributors.push(data); return { id: 'd1' } },
        },
      })
    },
  }
  const input = { distributorName: 'Empresa prueba', name: 'Usuario prueba', email: 'TEST@EXAMPLE.COM', password: 'test-password-only' }
  const user = await createInitialAdmin(prisma, input)
  assert.equal(user.email, 'test@example.com')
  assert.equal(state.users[0].role, 'ADMIN')
  assert.equal(state.users[0].isSuperAdmin, true)
  assert.notEqual(state.users[0].passwordHash, input.password)
  assert.equal(await bcrypt.compare(input.password, state.users[0].passwordHash), true)
  await assert.rejects(createInitialAdmin(prisma, input), /ya tiene usuarios/)
  assert.equal(state.users.length, 1)
  await assert.rejects(createInitialAdmin(prisma, { ...input, password: 'short' }))
})

test('inicio de sesión valida origen, credenciales y usuario activo', async () => {
  const { BusinessError } = setup()
  const { LoginSchema } = loadTypeScript('lib/validators/auth.ts')
  const { validateAuthRequest, readAuthJson } = loadTypeScript('lib/auth-request.ts', { '@/lib/business': { BusinessError } })
  let allowed = true
  let ipAllowed = true
  const limiter = { reserveAuthIpAttempt: async () => ipAllowed, reserveLoginAttempt: async () => allowed, clearLoginAttempts: async () => {} }
  let user = null
  let session = null
  const { POST } = loadTypeScript('app/api/auth/login/route.ts', {
    bcryptjs: { default: { hashSync: () => 'dummy', compare: async (password, hash) => password === 'correct' && hash === 'hash' } },
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/auth': { createSession: async (value) => { session = value } },
    '@/lib/auth-request': { validateAuthRequest, readAuthJson },
    '@/lib/business': { BusinessError },
    '@/lib/db': { db: { user: { findUnique: async () => user } } },
    '@/lib/login-rate-limit': limiter,
    '@/lib/validators/auth': { LoginSchema },
  })
  const request = (password, origin = 'http://localhost') => new Request('http://localhost/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin, host: 'localhost' },
    body: JSON.stringify({ email: 'TEST@EXAMPLE.COM', password }),
  })
  assert.equal((await POST(request('correct', 'http://other.example'))).status, 403)
  ipAllowed = false
  assert.equal((await POST(request('correct'))).status, 429)
  ipAllowed = true
  assert.equal((await POST(request('incorrect'))).status, 401)
  allowed = false
  assert.equal((await POST(request('correct'))).status, 429)
  assert.equal(session, null)
  allowed = true
  user = { id: 'u1', email: 'test@example.com', distributorId: 'd1', active: false, passwordHash: 'hash', sessionVersion: 0, distributor: { active: true } }
  assert.equal((await POST(request('correct'))).status, 401)
  assert.equal(session, null)
  user.active = true
  assert.equal((await POST(request('correct'))).status, 200)
  assert.deepEqual(session, { userId: 'u1', email: 'test@example.com', distributorId: 'd1', sessionVersion: 0 })
})

test('el origen de autenticación usa el host solicitado aunque Next normalice la URL', () => {
  const { BusinessError } = setup()
  const { validateAuthRequest } = loadTypeScript('lib/auth-request.ts', { '@/lib/business': { BusinessError } })
  const headers = { 'content-type': 'application/json', host: '127.0.0.1:39175', 'x-forwarded-proto': 'http' }
  assert.doesNotThrow(() => validateAuthRequest(new Request('http://localhost:39175/api/auth/login', {
    method: 'POST', headers: { ...headers, origin: 'http://127.0.0.1:39175' },
  })))
  assert.throws(() => validateAuthRequest(new Request('http://localhost:39175/api/auth/login', {
    method: 'POST', headers: { ...headers, origin: 'http://other.example' },
  })), /Origen no autorizado/)
})

test('la autenticación limita el cuerpo real incluso sin Content-Length', async () => {
  const { BusinessError } = setup()
  const { readAuthJson } = loadTypeScript('lib/auth-request.ts', { '@/lib/business': { BusinessError } })
  const request = (body, headers = {}) => new Request('http://localhost', { method: 'POST', headers, body })
  assert.equal((await readAuthJson(request(`"${'a'.repeat(16382)}"`))).length, 16382)
  await assert.rejects(readAuthJson(request(`"${'a'.repeat(16383)}"`)), (error) => error.status === 413)
  await assert.rejects(readAuthJson(request('{}', { 'content-length': '16385' })), (error) => error.status === 413)
  await assert.rejects(readAuthJson(request('{')), /JSON válido/)
})

test('sesión firmada es temporal y rechaza tokens alterados', async () => {
  const previous = process.env.NEXTAUTH_SECRET
  process.env.NEXTAUTH_SECRET = 'test-secret-only-not-for-production-123456'
  let token
  let options
  const store = {
    get: () => token ? { value: token } : undefined,
    set: (_name, value, config) => { token = value; options = config },
  }
  try {
    const auth = loadTypeScript('lib/auth.ts', { 'next/headers': { cookies: async () => store }, '@/lib/db': { db: {} } })
    await auth.createSession({ userId: 'u1', email: 'test@example.com', distributorId: 'd1', sessionVersion: 0 })
    assert.equal(options.httpOnly, true)
    assert.equal(options.maxAge, 28800)
    assert.equal((await auth.verifyAuth()).distributorId, 'd1')
    const parts = token.split('.')
    parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1)
    token = parts.join('.')
    assert.equal(await auth.verifyAuth(), null)
    await auth.clearSession()
    assert.equal(options.maxAge, 0)
  } finally {
    if (previous === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = previous
  }
})

test('la sesión exige versión vigente y distribuidora activa en la base de datos', async () => {
  const previous = process.env.NEXTAUTH_SECRET
  process.env.NEXTAUTH_SECRET = 'test-secret-only-not-for-production-123456'
  let token
  let where
  const store = { get: () => ({ value: token }), set: (_name, value) => { token = value } }
  try {
    const auth = loadTypeScript('lib/auth.ts', {
      'next/headers': { cookies: async () => store },
      '@/lib/db': { db: { user: { findFirst: async (query) => { where = query.where; return null } } } },
    })
    await auth.createSession({ userId: 'u1', email: 'test@example.com', distributorId: 'd1', sessionVersion: 3 })
    assert.equal(await auth.getActiveUser(), null)
    assert.deepEqual(where, { id: 'u1', distributorId: 'd1', active: true, sessionVersion: 3, distributor: { active: true } })
  } finally {
    if (previous === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = previous
  }
})

test('registro de distribuidora guarda solicitud sin crear cuenta activa', async () => {
  const { BusinessError } = setup()
  const created = {}
  const db = { $transaction: async (callback) => callback({
    user: {
      count: async () => 1,
      findUnique: async () => null,
    },
    registrationRequest: { create: async ({ data }) => { created.request = data } },
  }) }
  const { registerDistributor } = loadTypeScript('lib/register.ts', {
    bcryptjs: { default: { hash: async () => 'hash-simulado' } },
    '@/lib/db': { db },
    '@/lib/business': { BusinessError },
  })
  const result = await registerDistributor({ distributorName: 'Cliente', name: 'Usuario', email: 'cliente@example.test', password: 'test-password-only', confirmPassword: 'test-password-only' })
  assert.equal(result.pending, true)
  assert.equal(created.request.email, 'cliente@example.test')
  assert.equal(created.request.passwordHash, 'hash-simulado')
})

test('aprobar solicitud crea gerente; rechazarla no crea distribuidora', async () => {
  const { BusinessError } = setup()
  let request = { id: 'r1', distributorName: 'Empresa', name: 'Persona', email: 'test@example.test', passwordHash: 'hash' }
  const created = []
  const audits = []
  const db = { $transaction: async (callback) => callback({
    registrationRequest: {
      findUnique: async () => request,
      deleteMany: async () => { request = null; return { count: 1 } },
    },
    distributor: { create: async ({ data }) => { created.push({ distributor: data }); return { id: 'new-tenant' } } },
    user: { create: async ({ data }) => { created.push({ user: data }); return { id: 'new-user' } } },
    supportAudit: { create: async ({ data }) => { audits.push(data) } },
  }) }
  const { applySupportAction } = loadTypeScript('lib/support.ts', {
    '@/lib/db': { db }, '@/lib/business': { BusinessError },
  })
  await applySupportAction('admin1', { action: 'approveRegistration', requestId: 'r1' })
  assert.equal(created[1].user.distributorId, 'new-tenant')
  assert.equal(created[1].user.role, 'MANAGER')
  assert.equal(created[1].user.passwordHash, 'hash')
  assert.notEqual(created[1].user.isSuperAdmin, true)
  assert.deepEqual(audits[0], { actorId: 'admin1', action: 'approveRegistration', distributorId: 'new-tenant', userId: 'new-user', requestId: 'r1', active: null })
  await assert.rejects(applySupportAction('admin1', { action: 'approveRegistration', requestId: 'r1' }), /ya procesada/)
  request = { id: 'r2', distributorName: 'Otra' }
  await applySupportAction('admin1', { action: 'rejectRegistration', requestId: 'r2' })
  assert.equal(created.length, 2)
  assert.equal(audits[1].requestId, 'r2')
})

test('solo superadministrador puede consultar solicitudes', async () => {
  let user = null
  const { GET } = loadTypeScript('app/api/admin/requests/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/auth': { getActiveUser: async () => user },
    '@/lib/support': { listRegistrationRequests: async () => [{ id: 'r1' }] },
  })
  assert.equal((await GET()).status, 401)
  user = { isSuperAdmin: false }
  assert.equal((await GET()).status, 403)
  user.isSuperAdmin = true
  assert.equal((await GET()).status, 200)
})

test('el panel de soporte solo autoriza al superadministrador', async () => {
  const { BusinessError } = setup()
  const { SupportActionSchema } = loadTypeScript('lib/validators/support.ts')
  let current = null
  let actor
  const { GET, POST } = loadTypeScript('app/api/admin/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/auth': { getActiveUser: async () => current },
    '@/lib/auth-request': { validateAuthRequest: () => {}, readAuthJson: (request) => request.json() },
    '@/lib/business': { BusinessError },
    '@/lib/support': { listDistributors: async () => [], applySupportAction: async (id) => { actor = id; return { updated: true } } },
    '@/lib/validators/support': { SupportActionSchema },
  })
  assert.equal((await GET()).status, 401)
  current = { isSuperAdmin: false }
  assert.equal((await GET()).status, 403)
  assert.equal((await POST(new Request('http://localhost/api/admin', { method: 'POST', body: '{}' }))).status, 403)
  current.isSuperAdmin = true
  current.id = 'real-admin'
  assert.equal((await GET()).status, 200)
  const response = await POST(new Request('http://localhost/api/admin', {
    method: 'POST', body: JSON.stringify({ action: 'user', distributorId: 'd1', userId: 'u1', active: false }),
  }))
  assert.equal(response.status, 200)
  assert.equal(actor, 'real-admin')
})

test('soporte crea solo gerentes o vendedores en distribuidoras activas', async () => {
  const { BusinessError } = setup()
  const { SupportActionSchema } = loadTypeScript('lib/validators/support.ts')
  const input = { action: 'createUser', distributorId: 'd1', name: 'Usuario', email: 'TEST@EXAMPLE.COM', role: 'STAFF', password: 'test-password-only' }
  assert.equal(SupportActionSchema.safeParse({ ...input, role: 'ADMIN' }).success, false)
  assert.equal(SupportActionSchema.safeParse({ ...input, isSuperAdmin: true }).success, false)
  const parsed = SupportActionSchema.parse(input)
  assert.equal(parsed.email, 'test@example.com')
  let created
  const audits = []
  const distributor = { id: 'd1', active: true }
  const db = { $transaction: async (callback) => callback({
    distributor: { findFirst: async () => distributor },
    user: { create: async ({ data }) => { created = data; return { id: 'u1' } } },
    supportAudit: { create: async ({ data }) => { audits.push(data) } },
  }) }
  const { applySupportAction } = loadTypeScript('lib/support.ts', {
    bcryptjs: { default: { hash: async () => 'hash-simulado' } },
    '@/lib/db': { db }, '@/lib/business': { BusinessError },
  })
  await applySupportAction('admin1', parsed)
  assert.equal(created.role, 'STAFF')
  assert.equal(created.distributorId, 'd1')
  assert.equal(created.passwordHash, 'hash-simulado')
  assert.notEqual(created.isSuperAdmin, true)
  assert.deepEqual(audits[0], { actorId: 'admin1', action: 'createUser', distributorId: 'd1', userId: 'u1', requestId: null, active: null })
  assert.equal(JSON.stringify(audits).includes(input.password), false)
  distributor.active = false
  await assert.rejects(applySupportAction('admin1', parsed), /suspendida/)
})

test('soporte revoca sesiones y protege cuentas superadministradoras', async () => {
  const { BusinessError } = setup()
  const distributor = { id: 'd1', active: true }
  let superAdmins = 0
  const user = { id: 'u1', distributorId: 'd1', isSuperAdmin: false, active: true }
  const changes = []
  const db = { $transaction: async (callback) => callback({
    distributor: {
      findFirst: async () => distributor,
      update: async ({ data }) => { distributor.active = data.active },
    },
    user: {
      count: async () => superAdmins,
      findFirst: async ({ where }) => where.isSuperAdmin === false && !user.isSuperAdmin ? user : null,
      updateMany: async (query) => { changes.push(query); return { count: 1 } },
    },
    supportAudit: { create: async () => {} },
  }) }
  const { applySupportAction } = loadTypeScript('lib/support.ts', {
    bcryptjs: { default: { hash: async () => 'hash-simulado' } },
    '@/lib/db': { db },
    '@/lib/business': { BusinessError },
  })
  await applySupportAction('admin1', { action: 'distributor', distributorId: 'd1', active: false })
  assert.deepEqual(changes[0], { where: { distributorId: 'd1' }, data: { sessionVersion: { increment: 1 } } })
  distributor.active = true
  superAdmins = 1
  await assert.rejects(applySupportAction('admin1', { action: 'distributor', distributorId: 'd1', active: false }), /superadministrador/)
  await applySupportAction('admin1', { action: 'password', distributorId: 'd1', userId: 'u1', password: 'test-password-only' })
  assert.equal(changes[1].data.passwordHash, 'hash-simulado')
  assert.deepEqual(changes[1].data.sessionVersion, { increment: 1 })
  user.isSuperAdmin = true
  await assert.rejects(applySupportAction('admin1', { action: 'password', distributorId: 'd1', userId: 'u1', password: 'test-password-only' }), /protegido/)
})
