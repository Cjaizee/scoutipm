import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import jwt from 'jsonwebtoken'

async function verify({ dbUnavailable = false, active = true, token } = {}) {
  const secret = 'offline-auth-test-secret'
  const context = vm.createContext({
    sessionVersion: hash => hash, jwt, process: { env: { JWT_SECRET: secret } }, console: { error() {} },
    prisma: { user: { findUnique: async () => {
      if (dbUnavailable) throw Object.assign(new Error('Database unreachable'), { code: 'P1001' })
      return { id: 'test-scout', role: 'USER', isActive: active, passwordHash: 'current' }
    } } },
  })
  const source = fs.readFileSync(new URL('../src/middleware/auth.js', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  vm.runInContext(source, context)
  const req = { headers: { authorization: `Bearer ${token || jwt.sign({ sub: 'test-scout', version: 'current' }, secret)}` } }
  let status, body, next = false
  const res = { status(value) { status = value; return this }, json(value) { body = value } }
  await context.requireAuth(req, res, () => { next = true })
  return { status, body, next, req }
}

test('database loss is 503, not an authentication rejection', async () => {
  const result = await verify({ dbUnavailable: true })
  assert.equal(result.status, 503)
  assert.equal(result.body.error.code, 'AUTH_UNAVAILABLE')
  assert.equal(result.next, false)
})

test('invalid tokens and deactivated accounts still return 401', async () => {
  assert.equal((await verify({ token: 'invalid-token' })).status, 401)
  assert.equal((await verify({ active: false })).status, 401)
})

test('valid sessions still resolve the current database user', async () => {
  const result = await verify()
  assert.equal(result.next, true)
  assert.equal('passwordHash' in result.req.user, false)
  assert.equal(result.req.user.id, 'test-scout')
})

test('a password reset invalidates the previous session', async () => {
  const token = jwt.sign({ sub: 'test-scout', version: 'old' }, 'offline-auth-test-secret')
  assert.equal((await verify({ token })).status, 401)
})
