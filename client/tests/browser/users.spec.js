import { test, expect } from '@playwright/test'

test('admin confirms removal in ScoutIPM and can retry after a server error', async ({ page }) => {
  const admin = { id: 'admin', name: 'Test Admin', role: 'ADMIN' }
  const account = {
    id: 'demo', name: 'Demo Scout', email: 'demo@example.test', role: 'USER',
    isActive: false, _count: { reports: 0, fields: 0 },
  }
  let attempts = 0
  await page.addInitScript(() => localStorage.setItem('sipm.token', 'test-session'))
  await page.route('**/api/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/auth/me') return route.fulfill({ json: { user: admin } })
    if (pathname === '/api/admin/users') return route.fulfill({ json: { users: [account] } })
    if (pathname === '/api/admin/users/demo' && route.request().method() === 'DELETE') {
      attempts++
      if (attempts === 1) return route.fulfill({ status: 409, json: { error: { message: 'Account has linked records.' } } })
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: {} })
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/users')
  await page.getByRole('button', { name: 'Remove user', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: 'Remove user?' })
  await expect(confirmation.getByText(account.email)).toBeVisible()
  await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmation).toBeHidden()
  expect(attempts).toBe(0)

  await page.getByRole('button', { name: 'Remove user', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Remove user' }).click()
  await expect(confirmation.getByRole('alert')).toHaveText('Account has linked records.')
  await confirmation.getByRole('button', { name: 'Remove user' }).click()
  await expect(confirmation).toBeHidden()
  await expect(page.getByText(account.email)).toHaveCount(0)
  expect(attempts).toBe(2)
})
