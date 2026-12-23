import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('Book 立即打开表单，商品核对在后台进行', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
  const before = f.requests.filter(r => r.path === '/rest/v1/dishes' && r.method === 'GET' && r.query.includes('dish-hair')).length
  const release = f.holdQueryNext('GET', '/rest/v1/dishes', 'id', 'dish-hair')
  try {
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
    await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/dishes' &&
      r.method === 'GET' && r.query.includes('dish-hair')).length).toBeGreaterThan(before)
    f.data.dishes.find(d => d.id === 'dish-hair')!.sold_out = true
    release()
    await expect(page.getByText('This service is no longer available for booking.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  } finally { release() }
})

test('详情预取时段，预约页保留时段并后台刷新', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  const slotsResponse = page.waitForResponse(r => r.url().includes('/rpc/ndjc_booking_slots'))
  await page.getByText('Test Haircut', { exact: true }).click()
  await (await slotsResponse).finished()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('30 min · UTC')).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await expect(page.getByRole('button', { name: '10:00', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_booking_slots')
  const before = f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_booking_slots').length
  try {
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await expect(page.getByText('30 min · UTC')).toBeVisible()
    await page.getByRole('button', { name: /Today/ }).first().click()
    await expect(page.getByRole('button', { name: '10:00', exact: true })).toBeEnabled()
    await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_booking_slots').length).toBeGreaterThan(before)
    f.respondNext('POST', '/rest/v1/rpc/ndjc_booking_slots', 200, {
      time_zone: 'UTC', duration_minutes: 30,
      days: [{ date: new Date().toISOString().slice(0, 10), available: false, reason: 'No available times',
        times: [{ time: '10:00', available: false }] }]
    })
    release()
    await expect(page.getByRole('button', { name: '10:00', exact: true })).toHaveCount(0)
  } finally { release() }
})
