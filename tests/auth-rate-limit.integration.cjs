const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')

test('el límite compartido resiste intentos simultáneos y vuelve a permitirlos al vencer', {
  skip: !process.env.TEST_DATABASE_URL && 'Se requiere una base PostgreSQL de prueba aislada',
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
  const previous = process.env.NEXTAUTH_SECRET
  process.env.NEXTAUTH_SECRET = 'test-secret-only-not-for-production-123456'
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'login-rate-limit.ts'), 'utf8')
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const module = { exports: {} }
  const localRequire = (name) => name === '@/lib/db' ? { db } : require(name)
  vm.runInThisContext(`(function(require, module, exports) { ${javascript}\n})`)(localRequire, module, module.exports)
  const { reserveLoginAttempt, clearLoginAttempts } = module.exports
  const key = `integration:${randomUUID()}`
  const now = Date.now()
  try {
    const results = await Promise.all(Array.from({ length: 15 }, () => reserveLoginAttempt(key, now)))
    assert.equal(results.filter(Boolean).length, 5)
    assert.equal(await reserveLoginAttempt(key, now), false)
    assert.equal(await reserveLoginAttempt(key, now + 15 * 60 * 1000), true)
    await clearLoginAttempts(key)
    assert.equal(await reserveLoginAttempt(key, now), true)
  } finally {
    await clearLoginAttempts(key)
    await db.$disconnect()
    if (previous === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = previous
  }
})

test('el límite por IP agrupa cuentas, normaliza IPv6 y exige proxy confiable en producción', {
  skip: !process.env.TEST_DATABASE_URL && 'Se requiere una base PostgreSQL de prueba aislada',
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
  const previous = {
    nodeEnv: process.env.NODE_ENV, proxy: process.env.AUTH_TRUST_PROXY, secret: process.env.NEXTAUTH_SECRET,
  }
  process.env.NODE_ENV = 'production'
  process.env.NEXTAUTH_SECRET = 'test-secret-only-not-for-production-123456'
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'login-rate-limit.ts'), 'utf8')
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const module = { exports: {} }
  const localRequire = (name) => name === '@/lib/db' ? { db } : require(name)
  vm.runInThisContext(`(function(require, module, exports) { ${javascript}\n})`)(localRequire, module, module.exports)
  const { reserveAuthIpAttempt, clearLoginAttempts } = module.exports
  const request = (ip) => new Request('https://example.test', { headers: ip ? { 'x-real-ip': ip } : {} })
  try {
    delete process.env.AUTH_TRUST_PROXY
    await assert.rejects(reserveAuthIpAttempt(request('2001:db8::1'), 'login'), /AUTH_TRUST_PROXY/)
    process.env.AUTH_TRUST_PROXY = 'railway'
    await assert.rejects(reserveAuthIpAttempt(request(), 'login'), /IP válida/)
    await assert.rejects(reserveAuthIpAttempt(request('192.0.2.1, 192.0.2.2'), 'login'), /IP válida/)
    const results = await Promise.all(Array.from({ length: 60 }, (_, i) =>
      reserveAuthIpAttempt(request(i % 2 ? '2001:db8::1' : '2001:0db8:0:0:0:0:0:1'), 'login')))
    assert.equal(results.filter(Boolean).length, 50)
    assert.equal(await reserveAuthIpAttempt(request('2001:db8::2'), 'login'), true)
    assert.equal(await reserveAuthIpAttempt(request('2001:db8::1'), 'register'), true)
  } finally {
    await clearLoginAttempts('ip:login:2001:db8::1')
    await clearLoginAttempts('ip:login:2001:db8::2')
    await clearLoginAttempts('ip:register:2001:db8::1')
    await db.$disconnect()
    for (const [name, value] of [['NODE_ENV', previous.nodeEnv], ['AUTH_TRUST_PROXY', previous.proxy], ['NEXTAUTH_SECRET', previous.secret]]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})
