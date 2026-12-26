import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-MYBOOK-04 @MYBOOK-04 付定金预约仅商家改期并同步退款截止时间', async ({ browser, context, page }) => {
  test.setTimeout(120_000)
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'paid-reschedule', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Move guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'paid-reschedule', state: 'paid', amount_minor: 1000, currency: 'usd', cancel_notice_hours: 24 }]
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  const openGuestBooking = async () => {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first().click()
  }
  try {
    await openGuestBooking()
    await expect(guest.getByRole('button', { name: 'Reschedule booking' })).toHaveCount(0)
    const oldDeadline = guest.getByText(/Full-refund deadline:/)
    await expect(oldDeadline).toBeVisible()
    const oldText = await oldDeadline.innerText()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByText('Test Haircut', { exact: true }).first().click()
    await expect(page.getByRole('status').filter({ hasText: oldText })).toBeVisible()
    await expect(page.getByText(/Contact the customer using the booking details or Chat/)).toBeVisible()
    await expect(page.getByText(/Explain that the deposit refund deadline will change/)).toBeVisible()
    await page.getByRole('button', { name: '11:00', exact: true }).click()
    const preview = page.getByRole('status').filter({ hasText: /Full-refund deadline:/ })
    await expect(preview).toBeVisible()
    const newText = await preview.innerText()
    expect(newText).not.toBe(oldText)
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect.poll(() => f.data.appointment_requests[0].preferred_time).toBe('11:00')
    expect(f.data.appointment_requests[0]).toMatchObject({ id: 'paid-reschedule', status: 'confirmed' })
    expect(f.data.fixture_deposits[0]).toMatchObject({ booking_id: 'paid-reschedule', state: 'paid', cancel_notice_hours: 24 })
    await openGuestBooking()
    await expect(guest.getByText(/11:00/).first()).toBeVisible()
    await expect(guest.getByText(newText, { exact: true })).toBeVisible()
    await guest.getByRole('checkbox', { name: 'Cancel this booking' }).click()
    await guest.getByRole('button', { name: 'Submit change' }).click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
    expect(f.data.fixture_deposits[0].state).toBe('refund_pending')
  } finally { await gc.close() }
})

test('G-MYBOOK-04 顾客取消原预约后可提交独立的新预约', async ({ context, page }) => {
  test.setTimeout(120_000)
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  await page.clock.setFixedTime(new Date(date + 'T00:00:00Z'))
  f.data.appointment_requests.push({ id: 'original-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Move guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  await page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  }).getByRole('button', { name: 'Confirmed', exact: true }).click()
  const cachedConfirmed = () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith('ndjc_customer_booking_queries_v1_'))
    .flatMap(key => JSON.parse(localStorage.getItem(key) || '[]') as { snapshot: { rows: { id: string; status: string }[] } }[])
    .some(entry => entry.snapshot.rows.some(row => row.id === 'original-booking' && row.status === 'confirmed')))
  await expect.poll(cachedConfirmed).toBe(true)
  await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first().click()
  await page.getByRole('checkbox', { name: 'Cancel this booking' }).click()
  await page.getByRole('button', { name: 'Submit change' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
  await expect.poll(cachedConfirmed).toBe(false)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Move guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect.poll(() => f.data.appointment_requests.length).toBe(2)
  expect(f.data.appointment_requests[0]).toMatchObject({ id: 'original-booking', status: 'cancelled' })
  expect(f.data.appointment_requests[1].id).not.toBe('original-booking')
})

test('G-MYBOOK-04 改期遇到时段冲突或预约被修改时不覆盖原记录', async ({ context, page }) => {
  test.setTimeout(120_000)
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  const row = { id: 'concurrent-move', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Move guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  f.data.appointment_requests.push(row)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByText('Test Haircut', { exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Schedule', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '11:00', exact: true }).click()
  f.data.appointment_requests.push({ ...row, id: 'busy-slot', preferred_time: '11:00',
    booking_start_local: date + 'T11:00:00', booking_end_local: date + 'T11:30:00' })
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.ndjc-booking-details-page').getByRole('alert')).toContainText('Unable to save')
  expect(row.preferred_time).toBe('10:00')
  f.data.appointment_requests.pop()
  await page.getByRole('button', { name: '11:00', exact: true }).click()
  row.updated_at = new Date(Date.now() + 60000).toISOString()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.ndjc-booking-details-page').getByRole('alert')).toContainText('Unable to save')
  expect(row.preferred_time).toBe('10:00')
})
