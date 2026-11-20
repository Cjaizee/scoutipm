import { test, expect } from '@playwright/test'

const user = { id: '11111111-1111-4111-8111-111111111111', name: 'Offline Scout', email: 'offline@example.test', role: 'USER' }
const field = { id: '22222222-2222-4222-8222-222222222222', name: 'Test Corn Field', crop: 'Corn', location: 'Test farm' }
const token = `test.${Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url')}.test`
async function leafPhoto(page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 16
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#236942'
    ctx.fillRect(0, 0, 16, 16)
    return canvas.toDataURL('image/png')
  })
  return Buffer.from(data.split(',')[1], 'base64')
}

async function records(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('scoutipm-offline-v1', 1)
    open.onsuccess = () => {
      const read = open.result.transaction('reports').objectStore('reports').getAll()
      read.onsuccess = () => { resolve(read.result.map(r => ({ ...r, photoSize: r.photo?.size || 0 }))); open.result.close() }
      read.onerror = () => reject(read.error)
    }
    open.onerror = () => reject(open.error)
  }))
}

test('open app saves offline and retries upload automatically with the same ID', async ({ page, context }) => {
  let posts = 0
  let offline = false
  const ids = []
  await context.addInitScript(value => {
    if (!localStorage.getItem('sipm.token')) localStorage.setItem('sipm.token', value)
  }, token)
  await context.route('**/api/**', async route => {
    if (offline) return route.abort('internetdisconnected')
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/fields') return route.fulfill({ json: { fields: [field] } })
    if (path === '/api/reports' && route.request().method() === 'POST') {
      posts++
      const id = route.request().postDataBuffer().toString().match(/name="clientRequestId"\r\n\r\n([^\r]+)/)?.[1]
      ids.push(id)
      if (posts === 1) return route.abort('connectionreset')
      return route.fulfill({ json: { report: { id, diagnosis: { status: 'COMPLETED' } } } })
    }
    if (path === '/api/reports') return route.fulfill({ json: { reports: [] } })
    return route.fulfill({ json: { summary: {}, reports: [] } })
  })
  await page.goto('/report/new')
  await expect(page.getByRole('option', { name: /Test Corn Field/ })).toBeAttached()
  offline = true
  await context.setOffline(true)
  await page.locator('input[type=file]').last().setInputFiles({ name: 'leaf.png', mimeType: 'image/png', buffer: await leafPhoto(page) })
  await expect(page.getByAltText('Preview')).toBeVisible()
  await page.getByLabel('Notes (optional)').fill('Symptoms recorded without a signal.')
  await page.getByRole('button', { name: 'Save report', exact: true }).click()
  await expect(page).toHaveURL(/\/reports$/)
  await expect.poll(async () => (await records(page))[0]?.status).toBe('pending')
  expect((await records(page))[0].photoSize).toBeGreaterThan(0)
  expect(posts).toBe(0)

  await expect(page.getByRole('region', { name: 'Offline report sync' })).toContainText('1 report(s) waiting to sync')
  await page.screenshot({ path: 'test-results/offline-saved.png', fullPage: true })
  expect((await records(page))[0].notes).toBe('Symptoms recorded without a signal.')
  expect((await records(page))[0].photoSize).toBeGreaterThan(0)
  await page.getByRole('link', { name: /New Report/i }).first().click()
  await expect(page.getByRole('option', { name: /Test Corn Field/ })).toBeAttached()

  offline = false
  await context.setOffline(false)
  await expect.poll(() => posts).toBe(1)
  await expect.poll(async () => (await records(page))[0]?.status).toBe('pending')
  expect((await records(page))[0].photoSize).toBeGreaterThan(0)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await records(page))[0]?.status).toBe('synced')
  expect(posts).toBe(2)
  expect(ids[0]).toBeTruthy()
  expect(ids[1]).toBe(ids[0])
  expect((await records(page))[0].photoSize).toBe(0)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  expect(posts).toBe(2)
})

test('another account queue stays private; rejected uploads keep their photo for attention', async ({ page, context }) => {
  let posts = 0
  await context.addInitScript(value => localStorage.setItem('sipm.token', value), token)
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/fields') return route.fulfill({ json: { fields: [field] } })
    if (route.request().method() === 'POST') {
      posts++
      return route.fulfill({ status: 422, json: { error: { message: 'Selected field no longer exists.' } } })
    }
    return route.fulfill({ json: { reports: [], summary: {} } })
  })
  await page.goto('/report/new')
  await expect(page.getByRole('option', { name: /Test Corn Field/ })).toBeAttached()
  await page.evaluate(async ({ user, field }) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('scoutipm-offline-v1', 1)
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction('reports', 'readwrite')
      const store = tx.objectStore('reports')
      const base = { fieldId: field.id, severity: 3, pestCategory: 'Insect', photo: new Blob(['photo'], { type: 'image/jpeg' }), createdAt: new Date().toISOString(), status: 'pending' }
      store.put({ ...base, id: crypto.randomUUID(), userId: 'another-account', fieldName: 'Private other account report' })
      store.put({ ...base, id: crypto.randomUUID(), userId: user.id, fieldName: 'Current scout report' })
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    db.close()
    window.dispatchEvent(new Event('offline-reports-changed'))
    window.dispatchEvent(new Event('online'))
  }, { user, field })
  await expect.poll(async () => (await records(page)).find(r => r.userId === user.id)?.status).toBe('failed')
  expect(posts).toBe(1)
  const saved = await records(page)
  expect(saved.find(r => r.userId !== user.id).status).toBe('pending')
  expect(saved.find(r => r.userId === user.id).photoSize).toBeGreaterThan(0)
  await page.getByText('Reports saved on this device (1)').click()
  await expect(page.getByText('Current scout report', { exact: true })).toBeVisible()
  await expect(page.getByText('Private other account report', { exact: true })).toHaveCount(0)
  await expect(page.getByText(/Needs attention: Selected field/)).toBeVisible()
})

test('storage failure does not claim a report was saved or clear the form', async ({ page, context }) => {
  let posts = 0
  await context.addInitScript(value => {
    localStorage.setItem('sipm.token', value)
    IDBFactory.prototype.open = () => { throw new DOMException('Storage full', 'QuotaExceededError') }
  }, token)
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/fields') return route.fulfill({ json: { fields: [field] } })
    if (route.request().method() === 'POST') posts++
    return route.fulfill({ json: { reports: [], summary: {} } })
  })
  await page.goto('/report/new')
  await expect(page.getByRole('option', { name: /Test Corn Field/ })).toBeAttached()
  await page.locator('input[type=file]').last().setInputFiles({ name: 'leaf.png', mimeType: 'image/png', buffer: await leafPhoto(page) })
  await expect(page.getByAltText('Preview')).toBeVisible()
  await page.getByLabel('Notes (optional)').fill('Keep this observation.')
  await page.getByRole('button', { name: 'Save report', exact: true }).click()
  await expect(page.locator('form')).toContainText('Could not save on this device.')
  await expect(page.getByLabel('Notes (optional)')).toHaveValue('Keep this observation.')
  await expect(page.getByAltText('Preview')).toBeVisible()
  await expect(page).toHaveURL(/\/report\/new$/)
  expect(posts).toBe(0)
})

test('expired authentication keeps the photo and resumes only after signing back in', async ({ page, context }) => {
  let expired = true
  await context.addInitScript(value => {
    if (!sessionStorage.getItem('test-session-seeded')) {
      localStorage.setItem('sipm.token', value)
      sessionStorage.setItem('test-session-seeded', 'yes')
    }
  }, token)
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/auth/config') return route.fulfill({ json: { allowRegistrations: false } })
    if (path === '/api/fields') return route.fulfill({ json: { fields: [field] } })
    if (route.request().method() === 'POST') {
      if (expired) return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Session expired.' } } })
      return route.fulfill({ json: { report: { id: 'accepted-report', diagnosis: { status: 'COMPLETED' } } } })
    }
    return route.fulfill({ json: { reports: [], summary: {} } })
  })
  await page.goto('/report/new')
  await expect(page.getByRole('option', { name: /Test Corn Field/ })).toBeAttached()
  await page.locator('input[type=file]').last().setInputFiles({ name: 'leaf.png', mimeType: 'image/png', buffer: await leafPhoto(page) })
  await expect(page.getByAltText('Preview')).toBeVisible()
  await page.getByRole('button', { name: 'Save report', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  expect((await records(page))[0].photoSize).toBeGreaterThan(0)
  expect((await records(page))[0].status).not.toBe('synced')
  expect(await page.evaluate(() => localStorage.getItem('sipm.token'))).toBeNull()
  expired = false
  await page.evaluate(value => localStorage.setItem('sipm.token', value), token)
  await page.reload()
  await expect.poll(async () => (await records(page))[0]?.status).toBe('synced')
})

test('a cold offline session shows a connection message and does not erase its token', async ({ page, context }) => {
  await context.addInitScript(value => {
    localStorage.setItem('sipm.token', value)
    Object.defineProperty(navigator, 'onLine', { get: () => false })
  }, token)
  await page.goto('/report/new')
  await expect(page.getByRole('heading', { name: 'Connection unavailable', exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('sipm.token'))).toBe(token)
  await expect(page).not.toHaveURL(/\/login$/)
})
