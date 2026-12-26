import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { defaultGuestId, fixtureStore } from './cloud-fixture'

test('customer bookings render without waiting for settings and reuse scoped data', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  fixture.data.appointment_requests.push({
    id: 'cache-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', customer_name: 'Guest', customer_contact: 'guest@example.test',
    service_title: 'Test Haircut', preferred_date: date, preferred_time: '10:00',
    status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let settingsRequested = false
  await context.route('**/rest/v1/appointment_settings*', async route => {
    settingsRequested = true
    await hold
    await route.fallback()
  })
  try {
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect.poll(() => settingsRequested).toBe(true)
    await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toBeVisible()
  } finally {
    release()
  }
})

test('customer bookings render before the deposit summary and recover after it', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  fixture.data.appointment_requests.push({
    id: 'slow-deposit-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Slow deposit booking', customer_name: 'Guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })
  const before = fixture.requests.length
  const release = fixture.holdNext('POST', '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')
  try {
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect.poll(() => fixture.requests.slice(before).some(r => r.path === '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')).toBeTruthy()
    await expect(page.locator('.ndjc-bookings-list-items').getByText('Slow deposit booking', { exact: true })).toBeVisible()
  } finally {
    release()
  }
  await expect(page.locator('.ndjc-bookings-list-items').getByText('Slow deposit booking', { exact: true })).toBeVisible()
})
