import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('Employees header collapses with the list and expands at the top', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  for (let index = 1; index <= 24; index++) {
    fixture.data.store_employees.push({
      id: 'employee-' + index, store_id: fixtureStore, name: 'Employee ' + String(index).padStart(2, '0'),
      active: true, weekly_schedule: [], date_exceptions: [], service_ids: null, updated_at: '2026-01-01T00:00:00Z'
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  const list = page.locator('.ndjc-apk-admin-employees-list')
  const header = page.locator('.ndjc-apk-admin-employees-header')
  const description = page.getByText('Manage employee services and working hours.', { exact: true })
  await expect(description).toBeVisible()
  await expect(header.getByText('24 employees')).toBeVisible()
  await expect(list.getByRole('button', { name: /Employee 01/ })).toBeVisible()
  await list.hover()
  await page.mouse.wheel(0, 600)
  await expect(description).toHaveCount(0)
  await expect(header.getByRole('button', { name: 'Add employee' })).toBeVisible()
  await expect(header.getByRole('heading', { name: 'Employees' })).toBeVisible()
  await page.mouse.wheel(0, -2000)
  await expect(description).toBeVisible()
  await header.getByRole('button', { name: 'Add employee' }).click()
  await expect(page.getByRole('heading', { name: 'Employee schedule' })).toBeVisible()
  await expect(header).toHaveCount(0)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(description).toBeVisible()
})

test('Employees empty state has no refresh button and failed loads can be retried', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  fixture.failAlways('GET', '/rest/v1/store_employees')
  await page.getByRole('button', { name: /^Employees/ }).click()
  await expect(page.getByText('Unable to load employees.', { exact: true })).toBeVisible()
  fixture.clearFailure('GET', '/rest/v1/store_employees')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('No employees yet', { exact: true })).toBeVisible()
  await expect(page.getByText('0 employees', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
  await expect.poll(() => fixture.requests.filter(r => r.method === 'GET' && r.path === '/rest/v1/store_employees').length)
    .toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('button', { name: 'Add employee' })).toBeEnabled()
})
