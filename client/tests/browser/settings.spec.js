import { test, expect } from '@playwright/test'

const user = { id: '11111111-1111-4111-8111-111111111111', name: 'Settings Admin', role: 'ADMIN' }
const token = `test.${Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url')}.test`
const defaults = { lowConfidenceThreshold: 60, severityAlertLevel: 4, defaultInterfaceLang: 'en', aiDiagnosisLang: 'same', allowRegistrations: true }

test('admin can open settings, discard edits, save changes, and reload saved values', async ({ page, context }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let saved = { ...defaults }
  let writes = 0
  await context.addInitScript(value => localStorage.setItem('sipm.token', value), token)
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/admin/settings') {
      if (route.request().method() === 'PUT') { saved = route.request().postDataJSON(); writes++ }
      return route.fulfill({ json: { settings: saved } })
    }
    return route.fulfill({ json: { fields: [] } })
  })
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  const toggle = page.getByRole('switch')
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect(writes).toBe(0)
  await toggle.click()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect.poll(() => writes).toBe(1)
  expect(saved.allowRegistrations).toBe(false)
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(errors).toEqual([])
})

test('settings load failure shows retry instead of a blank page or editable defaults', async ({ page, context }) => {
  let available = false
  await context.addInitScript(value => localStorage.setItem('sipm.token', value), token)
  await context.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill({ json: { user } })
    if (path === '/api/admin/settings') return available
      ? route.fulfill({ json: { settings: defaults } })
      : route.fulfill({ status: 503, json: { error: { message: 'Settings service unavailable.' } } })
    return route.fulfill({ json: { fields: [] } })
  })
  await page.goto('/settings')
  await expect(page.getByRole('alert')).toContainText('Could not load settings')
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0)
  available = true
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeVisible()
})
