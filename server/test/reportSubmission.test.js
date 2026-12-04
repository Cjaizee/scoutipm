import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { getSettings } from '../src/config/settingsStore.js'
import { validatePhoto } from '../src/validators/photo.js'
import { withReportPhoto, failureCode, currentDiagnosis } from '../src/config/reportPhotos.js'
import { reportVisibilityWhere } from '../src/middleware/reportVisibility.js'
import vm from 'node:vm'
import { z } from 'zod'
import { AppError } from '../src/middleware/errorHandler.js'

import sharp from 'sharp'

const photo = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'green' } }).png().toBuffer()

function fixture() {
  const records = new Map()
  const routes = {}
  let uploads = 0
  let diagnoses = 0
  let race = false
  const storage = {
    upload: async () => { uploads++; return { error: null } },
    remove: async () => ({ error: null }),
  }
  const prisma = {
    field: { findUnique: async () => ({ id: '22222222-2222-4222-8222-222222222222', crop: 'Corn' }) },
    report: {
      findUnique: async ({ where }) => records.get(where.id),
      findFirst: async ({ where }) => {
        const report = records.get(where.id)
        return report?.scoutId === where.scoutId ? report : null
      },
      create: async ({ data }) => {
        if (race) { records.set(data.id, { ...data, diagnosis: { status: 'PENDING' } }); throw Object.assign(new Error('Duplicate'), { code: 'P2002' }) }
        records.set(data.id, { ...data, diagnosis: { status: 'PENDING' } })
        return records.get(data.id)
      },
    },
    diagnosis: { update: async ({ where, data }) => {
      const report = records.get(where.reportId)
      report.diagnosis = data
      return data
    } },
  }
  const router = Object.fromEntries(['get', 'post', 'patch', 'delete'].map(method => [method, (path, ...handlers) => { routes[`${method}:${path}`] = handlers.at(-1) }]))
  const source = fs.readFileSync(new URL('../src/routes/reports.js', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replace('export default router', '')
  vm.runInNewContext(source, {
    Router: () => router, withReportPhoto, failureCode, getSettings, validatePhoto, z, prisma, AppError, process, Buffer, console,
    crypto: { randomUUID: () => '33333333-3333-4333-8333-333333333333' },
    multer: Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) }),
    supabase: { storage: { from: () => storage } },
    diagnoseReport: async () => { diagnoses++; return { imageValid: true, confidence: 0.9 } },
    requireAuth: () => {}, requireAdmin: () => {}, requireOwnerOrAdmin: () => () => {}, diagnoseLimiter: () => {},
    reportVisibilityWhere, privateResponse: () => {},
  })
  async function submit(userId = 'scout-1', clientRequestId = '11111111-1111-4111-8111-111111111111') {
    let body, error, status = 200
    await routes['post:/']({ user: { id: userId }, body: {
      clientRequestId, fieldId: '22222222-2222-4222-8222-222222222222', pestCategory: 'Insect', severity: '3',
    }, file: { mimetype: 'image/png', buffer: photo } }, {
      status: value => { status = value; return { json: value => { body = value } } },
      json: value => { body = value },
    }, err => { error = err })
    return { body, error, status }
  }
  return { routes, prisma, storage, records, submit, setRace: () => { race = true }, stats: () => ({ uploads, diagnoses }) }
}

test('retry after a lost response returns the original report without re-uploading or diagnosing', async () => {
  const f = fixture()
  const first = await f.submit()
  const retry = await f.submit()
  assert.equal(first.status, 201)
  assert.equal(first.body.report.photoUrl, `/api/reports/${first.body.report.id}/photo`)
  assert.equal(retry.body.report.photoUrl, first.body.report.photoUrl)
  assert.equal('photoPublicId' in retry.body.report, false)
  assert.equal(f.records.get(first.body.report.id).photoUrl, '')
  assert.equal(retry.status, 200)
  assert.equal(first.body.report.id, retry.body.report.id)
  assert.equal(f.records.size, 1)
  assert.deepEqual(f.stats(), { uploads: 1, diagnoses: 1 })
})

test('a different account cannot retrieve a report by reusing its submission ID', async () => {
  const f = fixture()
  await f.submit()
  const other = await f.submit('scout-2')
  assert.equal(other.error.statusCode, 409)
  assert.equal(other.body, undefined)
})

test('a unique constraint race returns the accepted report without running a second diagnosis', async () => {
  const f = fixture()
  f.setRace()
  const result = await f.submit()
  assert.equal(result.status, 200)
  assert.ok(result.body.report.id)
  assert.equal(f.stats().diagnoses, 0)
})

test('invalid submission IDs fail validation before upload', async () => {
  const f = fixture()
  const result = await f.submit('scout-1', 'invalid')
  assert.equal(result.error.name, 'ZodError')
  assert.deepEqual(f.stats(), { uploads: 0, diagnoses: 0 })
})

test('legacy storage links and paths are omitted from responses', () => {
  assert.deepEqual(withReportPhoto({ id: 'one', photoPublicId: 'path', photoUrl: 'legacy' }),
    { id: 'one', photoUrl: '/api/reports/one/photo' })
})

test('photo reads check report visibility before downloading private bytes', async () => {
  const { routes, prisma, storage } = fixture()
  const downloads = []
  prisma.report.findFirst = async ({ where }) => {
    const [id, visibility] = where.AND
    assert.equal(id.id, 'admin-report')
    return visibility.scout?.is?.role === 'USER' ? null : { photoPublicId: 'admin/photo.jpg' }
  }
  storage.download = async path => {
    downloads.push(path)
    return { data: new Blob(['photo'], { type: 'image/jpeg' }) }
  }
  async function read(role) {
    let result
    await routes['get:/:id/photo']({ params: { id: 'admin-report' }, user: { role } },
      { type: mime => ({ send: bytes => { result = [mime, bytes.toString()] } }) },
      err => { result = err.statusCode })
    return result
  }
  assert.equal(await read('USER'), 404)
  assert.deepEqual(downloads, [])
  assert.deepEqual(await read('ADMIN'), ['image/jpeg', 'photo'])
  assert.deepEqual(downloads, ['admin/photo.jpg'])
  storage.download = async () => ({ error: new Error('unavailable') })
  assert.equal(await read('ADMIN'), 502)
})

test('rejects mislabeled and corrupt photos', async () => {
  await assert.rejects(validatePhoto({ buffer: photo, mimetype: 'image/jpeg' }), { statusCode: 422 })
  await assert.rejects(validatePhoto({ buffer: photo.subarray(0, 34), mimetype: 'image/png' }), { statusCode: 422 })
})

test('existing diagnoses follow the current threshold, including the boundary', () => {
  const diagnosis = { status: 'COMPLETED', confidence: 0.6 }
  assert.equal(currentDiagnosis(diagnosis, { lowConfidenceThreshold: 60 }).lowConfidence, false)
  assert.equal(currentDiagnosis(diagnosis, { lowConfidenceThreshold: 61 }).lowConfidence, true)
})

test('legacy provider errors never reach the client', () => {
  for (const [error, code] of [['429', 'aiLimit'], ['404', 'aiModel'], ['timed out', 'aiTimeout'], ['503', 'aiUnavailable']]) {
    const result = currentDiagnosis({ status: 'FAILED', rawResponse: { error } })
    assert.equal(result.failureCode, code)
    assert.equal(result.rawResponse, null)
  }
})

test('admin review saves the reviewer and refuses a stale diagnosis', async () => {
  const { routes, prisma } = fixture()
  const updatedAt = new Date('2026-12-04T00:00:00Z')
  const report = {
    id: 'report-1',
    diagnosis: { id: 'diagnosis-1', status: 'COMPLETED', updatedAt, confidence: 0.6 },
  }
  prisma.report.findUnique = async () => report
  let writes = 0
  prisma.diagnosis.updateMany = async ({ where, data }) => {
    assert.equal(where.updatedAt, updatedAt)
    assert.equal(where.reviewedAt, null)
    Object.assign(report.diagnosis, data)
    writes++
    return { count: 1 }
  }
  async function review(date) {
    let result
    await routes['post:/:id/review']({
      params: { id: report.id },
      user: { name: 'Test Admin' },
      body: { updatedAt: date.toISOString() },
    }, { json: body => { result = body.report } }, err => { result = err.statusCode })
    return result
  }
  assert.equal(await review(new Date(0)), 409)
  const saved = await review(updatedAt)
  assert.equal(saved.diagnosis.reviewedByName, 'Test Admin')
  assert.ok(saved.diagnosis.reviewedAt)
  await review(updatedAt)
  assert.equal(writes, 1)
})
