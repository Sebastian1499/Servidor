const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')

function loadSupport(db) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'support.ts'), 'utf8')
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const module = { exports: {} }
  class BusinessError extends Error {}
  const localRequire = (name) => {
    if (name === '@/lib/db') return { db }
    if (name === '@/lib/business') return { BusinessError }
    return require(name)
  }
  vm.runInThisContext(`(function(require, module, exports) { ${javascript}\n})`)(localRequire, module, module.exports)
  return module.exports
}

test('la auditoría de soporte se guarda con la acción y su error revierte la operación', {
  skip: !process.env.TEST_DATABASE_URL && 'Se requiere una base PostgreSQL de prueba aislada',
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
  const token = randomUUID()
  const distributor = await db.distributor.create({ data: { name: `Prueba ${token}` } })
  const input = {
    action: 'createUser', distributorId: distributor.id, name: 'Usuario de prueba',
    email: `${token}@example.test`, role: 'STAFF', password: 'clave-solo-para-prueba',
  }
  try {
    await loadSupport(db).applySupportAction(`actor-${token}`, input)
    const user = await db.user.findUniqueOrThrow({ where: { email: input.email } })
    const audit = await db.supportAudit.findFirstOrThrow({ where: { actorId: `actor-${token}` } })
    assert.equal(audit.userId, user.id)
    assert.equal(audit.distributorId, distributor.id)
    assert.equal(audit.action, 'createUser')
    assert.equal(JSON.stringify(audit).includes(input.password), false)
    assert.equal(JSON.stringify(audit).includes(user.passwordHash), false)

    const failingDb = {
      $transaction: (callback, options) => db.$transaction((tx) => callback(new Proxy(tx, {
        get: (target, key) => key === 'supportAudit'
          ? { create: async () => { throw new Error('auditoría no disponible') } }
          : target[key],
      })), options),
    }
    const failedEmail = `fail-${token}@example.test`
    await assert.rejects(loadSupport(failingDb).applySupportAction(`actor-${token}`, { ...input, email: failedEmail }), /auditoría no disponible/)
    assert.equal(await db.user.count({ where: { email: failedEmail } }), 0)
    assert.equal(await db.supportAudit.count({ where: { actorId: `actor-${token}` } }), 1)
  } finally {
    await db.supportAudit.deleteMany({ where: { actorId: `actor-${token}` } })
    await db.distributor.delete({ where: { id: distributor.id } })
    await db.$disconnect()
  }
})
