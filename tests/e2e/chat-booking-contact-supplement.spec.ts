import { selectDate } from './date-picker-helper'
import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-X33 G-X34 预约联系进入对应商户和顾客会话并返回', async ({ browser, context, page }) => {
  test.setTimeout(60000)
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'contact-chat-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Contact guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.getByRole('button', { name: 'Chat merchant', exact: true }).click()
    const pending = guest.locator('.ndjc-pending-appointment-bar')
    await expect(pending).toBeVisible()
    await pending.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.some(r => String(r.text).includes('⟪B⟫'))).toBe(true)
    await guest.getByRole('textbox', { name: 'Message', exact: true }).fill('Question about booking')
    await guest.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.some(r => r.plain_text === 'Question about booking')).toBe(true)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('button', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await page.getByRole('button', { name: 'Chat customer', exact: true }).click()
    await expect(page.getByText('Question about booking', { exact: true })).toBeVisible()
    await page.locator('.ndjc-pending-appointment-bar').getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Booking reply')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.some(r => r.plain_text === 'Booking reply')).toBe(true)
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(guest.getByText('Booking reply', { exact: true })).toBeVisible()
    await guest.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(guest.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  } finally { await gc.close() }
})
