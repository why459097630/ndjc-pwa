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

test('customer booking filters restore their own saved window after reload', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  const base = {
    store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    customer_name: 'Guest', customer_contact: 'guest@example.test', preferred_date: date,
    preferred_time: '10:00', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  }
  fixture.data.appointment_requests.push(
    { ...base, id: 'confirmed-cache', service_title: 'Cached confirmed booking', status: 'confirmed' },
    { ...base, id: 'pending-cache', service_title: 'Cached pending booking', status: 'pending' }
  )
  const openBookings = () => page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  const pickStatus = (status: string) => page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  }).getByRole('button', { name: status, exact: true }).click()
  const list = page.locator('.ndjc-bookings-list-items')
  const path = '/rest/v1/rpc/ndjc_appointment_list_page'
  const saved = (status: string) => page.evaluate(value => Object.keys(localStorage)
    .filter(key => key.startsWith('ndjc_customer_booking_queries_v1_'))
    .some(key => {
      const entries: { query: string }[] = JSON.parse(localStorage.getItem(key) || '[]')
      return entries.some(entry => JSON.parse(entry.query)[3]?.status === value)
    }), status)
  await page.goto('/pwa/' + fixtureStore)
  await openBookings()
  await pickStatus('Confirmed')
  await expect(list.getByText('Cached confirmed booking')).toBeVisible()
  await expect.poll(() => saved('confirmed')).toBeTruthy()
  await pickStatus('Pending')
  await expect(list.getByText('Cached pending booking')).toBeVisible()
  await expect.poll(() => saved('pending')).toBeTruthy()
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  fixture.data.appointment_requests[0].service_title = 'Updated confirmed booking'
  const before = fixture.requests.length
  const releaseAll = fixture.holdNext('POST', path)
  let releaseFiltered: (() => void) | undefined
  try {
    await openBookings()
    await expect.poll(() => fixture.requests.slice(before).some(r => r.path === path)).toBeTruthy()
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith('ndjc_scoped_appointments_v1_')) localStorage.removeItem(key)
    })
    releaseFiltered = fixture.holdNext('POST', path)
    await pickStatus('Confirmed')
    await expect.poll(() => fixture.requests.slice(before).filter(r => r.path === path).length).toBeGreaterThanOrEqual(2)
    await expect(list.getByText('Cached confirmed booking')).toBeVisible()
    releaseFiltered()
    await expect(list.getByText('Updated confirmed booking')).toBeVisible()
  } finally {
    releaseFiltered?.()
    releaseAll()
  }
})
