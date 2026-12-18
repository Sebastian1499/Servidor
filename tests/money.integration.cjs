const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID } = require('node:crypto')
const { Prisma, PrismaClient } = require('@prisma/client')

function load(file, dependencies) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const module = { exports: {} }
  const localRequire = (name) => name in dependencies ? dependencies[name] : require(name)
  vm.runInThisContext(`(function(require, module, exports) { ${javascript}\n})`)(localRequire, module, module.exports)
  return module.exports
}

test('importes decimales se conservan en ventas, abonos y respuestas', {
  skip: !process.env.TEST_DATABASE_URL && 'Se requiere una base PostgreSQL de prueba aislada',
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
  const distributor = await db.distributor.create({ data: { name: `Prueba ${randomUUID()}` } })
  try {
    const product = await db.product.create({ data: {
      distributorId: distributor.id, name: 'Producto', sku: 'prueba',
      unit: 'unidad', stock: 5, costPrice: '0.10', salePrice: '0.10',
    } })
    const customer = await db.customer.create({ data: {
      distributorId: distributor.id, businessName: 'Cliente de prueba', businessType: 'OTRO',
    } })
    const { registerSale, registerPayment } = load('lib/business.ts', { '@/lib/db': { db } })
    const sale = await registerSale(distributor.id, {
      customerId: customer.id, items: [{ productId: product.id, quantity: 3, unitPrice: 0.1 }],
      payment: { amount: 0.1, method: 'CASH' },
    })
    assert.equal(sale.pendingAmount, 0.2)
    assert.equal((await db.sale.findUniqueOrThrow({ where: { id: sale.id } })).totalAmount.toString(), '0.3')
    assert.equal((await db.customer.findUniqueOrThrow({ where: { id: customer.id } })).creditBalance.toString(), '0.2')
    const payment = await registerPayment(distributor.id, { saleId: sale.id, amount: 0.2, method: 'CASH' })
    assert.equal(payment.status, 'PAID')
    assert.equal((await db.customer.findUniqueOrThrow({ where: { id: customer.id } })).creditBalance.toString(), '0')
    assert.equal((await db.payment.aggregate({ where: { saleId: sale.id }, _sum: { amount: true } }))._sum.amount.toString(), '0.3')

    const { getBusiness } = load('lib/api.ts', {
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
      '@/lib/auth': { getActiveUser: async () => ({ distributorId: distributor.id }) },
      '@/lib/business': { BusinessError: class BusinessError extends Error {} },
      '@/lib/permissions': { canManageOperations: () => true, canViewInventory: () => true },
    })
    const response = await getBusiness(() => db.sale.findUniqueOrThrow({ where: { id: sale.id } }))
    assert.equal(response.status, 200)
    assert.equal(response.body.data.totalAmount, 0.3)
    assert.equal(response.body.data.paidAmount, 0.3)
    assert.equal(typeof response.body.data.totalAmount, 'number')
    const invalid = await getBusiness(async () => new Prisma.Decimal('90071992547409.91'))
    assert.equal(invalid.status, 500)
  } finally {
    await db.inventoryMovement.deleteMany({ where: { distributorId: distributor.id } })
    await db.payment.deleteMany({ where: { distributorId: distributor.id } })
    await db.saleItem.deleteMany({ where: { sale: { distributorId: distributor.id } } })
    await db.sale.deleteMany({ where: { distributorId: distributor.id } })
    await db.customer.deleteMany({ where: { distributorId: distributor.id } })
    await db.product.deleteMany({ where: { distributorId: distributor.id } })
    await db.distributor.delete({ where: { id: distributor.id } })
    await db.$disconnect()
  }
})
