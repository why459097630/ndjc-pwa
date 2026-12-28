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
  await expect(list.getByRole('button', { name: /^Employee 01.*View schedule/ })).toBeVisible()
  await expect(list.getByText('— No more employees —', { exact: true })).toHaveCount(1)
  const first = (await list.locator('.ndjc-linked-catalog-item-card').nth(0).boundingBox())!
  const second = (await list.locator('.ndjc-linked-catalog-item-card').nth(1).boundingBox())!
  const listBox = (await list.boundingBox())!
  const headingBox = (await header.getByRole('heading', { name: 'Employees' }).boundingBox())!
  expect(first.x).toBeCloseTo(headingBox.x, 0)
  expect(first.x - listBox.x).toBeGreaterThanOrEqual(16)
  expect(first.width).toBeLessThanOrEqual(420)
  expect(second.y - first.y - first.height).toBeCloseTo(6, 0)
  await list.hover()
  await page.mouse.wheel(0, 600)
  await expect(description).toHaveCount(0)
  await expect(header.getByRole('button', { name: 'Add employee' })).toBeVisible()
  await expect(header.getByRole('heading', { name: 'Employees' })).toBeVisible()
  await expect(header.getByText('24 employees')).toBeVisible()
  await page.mouse.wheel(0, -2000)
  await expect(description).toBeVisible()
  await header.getByRole('button', { name: 'Add employee' }).click()
  await expect(page.getByRole('heading', { name: 'Employee schedule' })).toBeVisible()
  await expect(header).toHaveCount(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(description).toBeVisible()
})

test('Employees keeps existing cards visible without a loading row during refresh', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.store_employees.push({
    id: 'employee-1', store_id: fixtureStore, name: 'Rose', active: true,
    weekly_schedule: [], date_exceptions: [], service_ids: null, updated_at: '2026-01-01T00:00:00.000Z'
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: /^Rose.*View schedule/ }).click()
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Rose edited')
  let release!: () => void
  let refreshing = false
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/rest/v1/store_employees?*', async route => {
    if (route.request().method() === 'GET') { refreshing = true; await held }
    await route.fallback()
  })
  try {
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => refreshing).toBe(true)
    await expect(page.locator('.ndjc-linked-catalog-item-card').filter({ hasText: 'Rose' })).toBeVisible()
    await expect(page.getByText('Loading employees…', { exact: true })).toHaveCount(0)
    await expect(page.locator('.ndjc-apk-admin-employees-header').getByText('1 employee')).toBeVisible()
  } finally { release() }
  await expect(page.getByRole('button', { name: /^Rose edited.*View schedule/ })).toBeVisible()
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
  await expect(page.getByText('— No more employees —', { exact: true })).toHaveCount(0)
  await expect(page.getByText('0 employees', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
  await expect.poll(() => fixture.requests.filter(r => r.method === 'GET' && r.path === '/rest/v1/store_employees').length)
    .toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('button', { name: 'Add employee' })).toBeEnabled()
})

test('Employees loading uses the shared spinner and editor actions remain usable', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/rest/v1/store_employees?*', async route => {
    await held
    await route.fallback()
  })
  let loadingHeaderHeight = 0
  try {
    await page.getByRole('button', { name: /^Employees/ }).click()
    const loading = page.getByRole('status').filter({ hasText: 'Loading employees…' })
    await expect(loading.locator('.ndjc-spinner')).toBeVisible()
    const header = page.locator('.ndjc-apk-admin-employees-header')
    await expect(header.getByText('— employees')).toBeVisible()
    loadingHeaderHeight = (await header.boundingBox())!.height
  } finally {
    release()
  }
  const header = page.locator('.ndjc-apk-admin-employees-header')
  await expect(header.getByText('0 employees')).toBeVisible()
  expect((await header.boundingBox())!.height).toBe(loadingHeaderHeight)
  await page.getByRole('button', { name: 'Add employee' }).click()
  await page.getByRole('button', { name: 'Add date' }).click()
  await expect(page.getByLabel('Date *', { exact: true })).toBeVisible()
  const dateBox = (await page.getByLabel('Date *', { exact: true }).boundingBox())!
  const remove = page.getByRole('button', { name: 'Remove date 1', exact: true })
  const removeBox = (await remove.boundingBox())!
  expect(removeBox.x).toBeGreaterThanOrEqual(dateBox.x + dateBox.width)
  await remove.click()
  await expect(page.getByLabel('Date *', { exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Test employee')
  await expect(page.getByRole('button', { name: 'Save employee' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Employees' })).toBeVisible()
})
