import { test, expect } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { selectTime } from './time-picker-helper'

test('门店休息设置保存、恢复并限制顾客选时与改期', async ({ browser, context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'UTC', updated_at: '2026-01-01T00:00:00.000Z'
  })
  test.setTimeout(120000)
  const day = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  fixture.data.appointment_requests.push({
    id: 'break-booking', store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Test Haircut', customer_name: 'Break guest', preferred_date: day, preferred_time: '11:00',
    booking_start_local: day + 'T11:00:00', booking_end_local: day + 'T11:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'confirmed',
    updated_at: new Date().toISOString(), created_at: new Date().toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const toggle = page.getByRole('button', { name: 'Store break', exact: true })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await selectTime(page, page.getByRole('button', { name: 'Break starts' }), '08:00')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Break must be within available hours, with the end after the start.')).toBeVisible()
  await selectTime(page, page.getByRole('button', { name: 'Break starts' }), '10:00')
  await selectTime(page, page.getByRole('button', { name: 'Break ends' }), '10:30')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings.find(r => r.store_id === fixtureStore)?.break_end_time).toBe('10:30')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Break starts' })).toContainText('10:00')

  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(guestContext, { guestId: defaultGuestId, sharedData: fixture.data })
  const guest = await guestContext.newPage()
  await guest.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
    await expect(guest.getByText(/30 min · UTC/)).toBeVisible()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toHaveCount(0)
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByRole('button', { name: 'Reschedule booking' })).toHaveCount(0)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByText('Test Haircut', { exact: true }).first().click()
      await expect(page.getByRole('button', { name: '10:00', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '11:00', exact: true })).toBeVisible()
    await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await toggle.click()
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect.poll(() => fixture.data.appointment_settings.find(r => r.store_id === fixtureStore)?.break_start_time).toBeNull()
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toBeVisible()
  } finally { await guestContext.close() }
})
