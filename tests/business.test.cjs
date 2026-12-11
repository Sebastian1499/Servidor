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
      { id: 'p1', distributorId: 'd1', active: true, name: 'Producto', stock: 5 },
      { id: 'p2', distributorId: 'd2', active: true, name: 'Ajeno', stock: 20 },
      { id: 'p3', distributorId: 'd1', active: true, name: 'Otro', stock: 1 },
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
    '@/lib/auth': { getActiveUser: async () => auth && user ? { id: 'u1', distributorId: 'd1' } : null },
    '@/lib/business': { BusinessError },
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
  assert.deepEqual(calls[2].where, { distributorId: 'tenant-activo', customer: { distributorId: 'tenant-activo' } })
})

test('validador de producto rechaza precios inválidos y distribuidora suministrada', () => {
  const { CreateProductSchema } = loadTypeScript('lib/validators/product.ts')
  const product = { sku: 'A', name: 'Producto', unit: 'kg', costPrice: 1.25, salePrice: 2 }
  assert.equal(CreateProductSchema.safeParse(product).success, true)
  assert.equal(CreateProductSchema.safeParse({ ...product, salePrice: 1.001 }).success, false)
  assert.equal(CreateProductSchema.safeParse({ ...product, costPrice: -1 }).success, false)
  assert.equal(CreateProductSchema.safeParse({ ...product, distributorId: 'otra' }).success, false)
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
  assert.deepEqual(query.where, { distributorId: 'd1', status: { not: 'CANCELLED' }, customer: { distributorId: 'd1' } })
})

test('resumen calcula el periodo, cartera total y agotados para la distribuidora', async () => {
  const calls = {}
  const { BusinessError } = setup()
  const db = {
    sale: { aggregate: async (query) => { calls.sales = query; return { _sum: { totalAmount: 40 } } } },
    payment: { aggregate: async (query) => { calls.payments = query; return { _sum: { amount: 0.1 + 0.2 } } } },
    product: { count: async (query) => { calls.products = query; return 2 } },
  }
  const { GET } = loadTypeScript('app/api/summary/route.ts', {
    '@/lib/api': { getBusiness: (action) => action('d1') },
    '@/lib/accounts': { outstandingSales: async (id) => {
      assert.equal(id, 'd1')
      return [{ totalAmount: 10, paidAmount: 3 }, { totalAmount: 4, paidAmount: 2 }]
    } },
    '@/lib/business': { BusinessError },
    '@/lib/db': { db },
  })
  const result = await GET(new Request('http://localhost/api/summary?start=2026-12-01T00:00:00Z&end=2026-12-10T00:00:00Z'))
  assert.deepEqual(result, { salesTotal: 40, collectedTotal: 0.3, pendingTotal: 9, outOfStock: 2 })
  assert.equal(calls.sales.where.distributorId, 'd1')
  assert.equal(calls.sales.where.customer.distributorId, 'd1')
  assert.equal(calls.sales.where.status.not, 'CANCELLED')
  assert.equal(calls.sales.where.createdAt.gte.toISOString(), '2026-12-01T00:00:00.000Z')
  assert.equal(calls.payments.where.distributorId, 'd1')
  assert.equal(calls.payments.where.sale.distributorId, 'd1')
  assert.equal(calls.payments.where.paidAt.lt.toISOString(), '2026-12-10T00:00:00.000Z')
  assert.deepEqual(calls.products.where, { distributorId: 'd1', active: true, stock: { lte: 0 } })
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

test('límite de inicio de sesión bloquea intentos y permite de nuevo al vencer', () => {
  const { reserveLoginAttempt, clearLoginAttempts } = loadTypeScript('lib/login-rate-limit.ts')
  for (let i = 0; i < 5; i++) assert.equal(reserveLoginAttempt('a@example.com', 1000), true)
  assert.equal(reserveLoginAttempt('a@example.com', 1000), false)
  assert.equal(reserveLoginAttempt('b@example.com', 1000), true)
  assert.equal(reserveLoginAttempt('a@example.com', 1000 + 15 * 60 * 1000), true)
  clearLoginAttempts('a@example.com')
  assert.equal(reserveLoginAttempt('a@example.com', 1000), true)
})

test('inicio de sesión valida origen, credenciales y usuario activo', async () => {
  const { BusinessError } = setup()
  const { LoginSchema } = loadTypeScript('lib/validators/auth.ts')
  const { validateAuthRequest } = loadTypeScript('lib/auth-request.ts', { '@/lib/business': { BusinessError } })
  const limiter = loadTypeScript('lib/login-rate-limit.ts')
  let user = null
  let session = null
  const { POST } = loadTypeScript('app/api/auth/login/route.ts', {
    bcryptjs: { default: { hashSync: () => 'dummy', compare: async (password, hash) => password === 'correct' && hash === 'hash' } },
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/auth': { createSession: async (value) => { session = value } },
    '@/lib/auth-request': { validateAuthRequest },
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
  assert.equal((await POST(request('incorrect'))).status, 401)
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

test('registro de distribuidora crea administrador ordinario en su propio tenant', async () => {
  const { BusinessError } = setup()
  const created = {}
  const db = { $transaction: async (callback) => callback({
    user: {
      count: async () => 1,
      create: async ({ data }) => { created.user = data },
    },
    distributor: { create: async ({ data }) => { created.distributor = data; return { id: 'new-tenant' } } },
  }) }
  const { registerDistributor } = loadTypeScript('lib/register.ts', {
    bcryptjs: { default: { hash: async () => 'hash-simulado' } },
    '@/lib/db': { db },
    '@/lib/business': { BusinessError },
    '@/scripts/bootstrap-admin.mjs': {},
  })
  await registerDistributor({ distributorName: 'Cliente', name: 'Usuario', email: 'cliente@example.test', password: 'test-password-only', confirmPassword: 'test-password-only' })
  assert.equal(created.user.distributorId, 'new-tenant')
  assert.equal(created.user.role, 'ADMIN')
  assert.notEqual(created.user.isSuperAdmin, true)
  assert.equal(created.user.passwordHash, 'hash-simulado')
})

test('el panel de soporte solo autoriza al superadministrador', async () => {
  const { BusinessError } = setup()
  const { SupportActionSchema } = loadTypeScript('lib/validators/support.ts')
  let current = null
  const { GET, POST } = loadTypeScript('app/api/admin/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
    '@/lib/auth': { getActiveUser: async () => current },
    '@/lib/auth-request': { validateAuthRequest: () => {} },
    '@/lib/business': { BusinessError },
    '@/lib/support': { listDistributors: async () => [], applySupportAction: async () => ({ updated: true }) },
    '@/lib/validators/support': { SupportActionSchema },
  })
  assert.equal((await GET()).status, 401)
  current = { isSuperAdmin: false }
  assert.equal((await GET()).status, 403)
  assert.equal((await POST(new Request('http://localhost/api/admin', { method: 'POST', body: '{}' }))).status, 403)
  current.isSuperAdmin = true
  assert.equal((await GET()).status, 200)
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
  }) }
  const { applySupportAction } = loadTypeScript('lib/support.ts', {
    bcryptjs: { default: { hash: async () => 'hash-simulado' } },
    '@/lib/db': { db },
    '@/lib/business': { BusinessError },
  })
  await applySupportAction({ action: 'distributor', distributorId: 'd1', active: false })
  assert.deepEqual(changes[0], { where: { distributorId: 'd1' }, data: { sessionVersion: { increment: 1 } } })
  distributor.active = true
  superAdmins = 1
  await assert.rejects(applySupportAction({ action: 'distributor', distributorId: 'd1', active: false }), /superadministrador/)
  await applySupportAction({ action: 'password', distributorId: 'd1', userId: 'u1', password: 'test-password-only' })
  assert.equal(changes[1].data.passwordHash, 'hash-simulado')
  assert.deepEqual(changes[1].data.sessionVersion, { increment: 1 })
  user.isSuperAdmin = true
  await assert.rejects(applySupportAction({ action: 'password', distributorId: 'd1', userId: 'u1', password: 'test-password-only' }), /protegido/)
})
