import { test, expect } from '@playwright/test'

test('scout logs a follow-up and sees the resolution in the timeline', async ({ page }) => {
  const user = { id: 'scout', name: 'Test Scout', role: 'USER' }
  const now = new Date().toISOString()
  const report = {
    id: 'case-1', scoutId: user.id, scout: user, field: { name: 'Demo field', crop: 'Tomato' },
    severity: 4, pestCategory: 'INSECT', createdAt: now,
  }
  let monitoring = { caseStatus: 'OPEN', resolvedAt: null, updatedAt: now, followUps: [] }
  await page.addInitScript(() => localStorage.setItem('sipm.token', 'test-session'))
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/auth/me') return route.fulfill({ json: { user } })
    if (pathname === '/api/reports/case-1') return route.fulfill({ json: { report } })
    if (pathname === '/api/reports/case-1/follow-ups') {
      if (route.request().method() === 'POST') {
        const payload = route.request().postDataJSON()
        expect(payload.updatedAt).toBe(monitoring.updatedAt)
        monitoring = {
          caseStatus: payload.status, resolvedAt: payload.status === 'RESOLVED' ? now : null, updatedAt: now,
          attention: payload.status === 'MONITORING' ? { increased: true, previousSeverity: 4, severity: 5, thresholdReached: true } : null,
          followUps: [{ ...payload, id: 'visit-' + monitoring.followUps.length, createdAt: now, recordedByName: user.name }, ...monitoring.followUps],
        }
      }
      return route.fulfill({ json: { monitoring } })
    }
    return route.fulfill({ json: { fields: [] } })
  })
  await page.goto('/report/case-1')
  const section = page.getByRole('region', { name: 'Pest Case Monitoring' })
  await expect(section.getByText('Severity 4/5 · Open')).toBeVisible()
  await expect(section.getByText('Initial severity')).toBeVisible()
  await section.getByRole('button', { name: 'Add follow-up' }).click()
  await expect(section.getByText('IPM guidance from this report')).toBeVisible()
  await section.getByLabel('What did you observe?').fill('Infestation increased')
  await section.getByLabel('Current severity (optional)').selectOption('5')
  await section.getByLabel('Next visit date (optional)').fill('2027-01-15')
  await section.getByRole('button', { name: 'Save follow-up' }).click()
  await expect(section.getByText('Needs attention')).toBeVisible()
  await expect(section.getByText('Jan 15, 2027', { exact: true })).toBeVisible()
  await section.getByRole('button', { name: 'Add follow-up' }).click()
  await section.getByLabel('Case status').selectOption('RESOLVED')
  await expect(section.getByLabel('Next visit date (optional)')).toHaveCount(0)
  await section.getByLabel('What did you observe?').fill('No visible infestation')
  await section.getByLabel('Action taken (optional)').fill('Recorded a field visit')
  await section.getByRole('button', { name: 'Save follow-up' }).click()
  await expect(section.getByText('No visible infestation')).toBeVisible()
  await expect(section.getByText('Resolved on', { exact: false })).toBeVisible()
  await expect(section.getByText('No severity recorded')).toBeVisible()
  await expect(section.getByText('Needs attention')).toHaveCount(0)
  await expect(section.getByText('Recorded a field visit', { exact: false })).toBeVisible()
})
