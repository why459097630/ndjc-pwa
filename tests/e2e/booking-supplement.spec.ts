import { chooseSelectValue } from './select-field-helper'
import { test, expect, type Page } from '@playwright/test'
import { selectDate } from './date-picker-helper'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const tomorrow = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
function booking(id = 'supplement-booking', status = 'pending') {
  return { id, store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Test Haircut', customer_name: 'Booking Guest', customer_contact: 'guest@example.test',
    preferred_date: tomorrow, preferred_time: '10:00', booking_start_local: tomorrow + 'T10:00:00',
    booking_end_local: tomorrow + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
    status, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
}
async function customerBookings(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
}
async function calendar(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), tomorrow)
}

test('G-APPT-01 新预约在顾客列表和商家日历回读', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const gc = await browser.newContext()
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  await guest.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await guest.getByPlaceholder('Enter your name').fill('New Guest')
    await guest.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
    await guest.getByRole('button', { name: '10:00', exact: true }).click()
    await guest.getByRole('button', { name: 'Submit request' }).click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
    await expect.poll(() => f.data.appointment_requests.length).toBe(1)
    const date = String(f.data.appointment_requests[0].preferred_date)
    await expect(guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first()).toBeVisible()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('tab', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await expect(page.getByRole('button', { name: /New Guest/ })).toBeVisible()
  } finally { await gc.close() }
})

for (const [label, status, group] of [['Confirmed', 'confirmed', 'G-X44'], ['Completed', 'completed', 'G-X45'], ['No-show', 'no_show', 'G-X46']] as const) {
  test(group + ' 商家状态 ' + label + ' 在顾客端回读', async ({ browser, context, page }) => {
    const f = await installBusinessFixture(context)
    f.data.appointment_requests.push(booking('status-booking', label === 'Confirmed' ? 'pending' : 'confirmed'))
    const gc = await browser.newContext()
    await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
    const guest = await gc.newPage()
    try {
      if (status === 'no_show' || status === 'completed') await page.clock.setFixedTime(new Date(tomorrow + 'T11:00:00Z'))
      await customerBookings(guest)
      await expect(guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first()).toBeVisible()
      await calendar(page)
      await page.getByRole('button', { name: /Booking Guest/ }).click()
      await page.getByRole('button', { name: label === 'No-show' ? 'No show' : label, exact: true }).click()
      await page.getByRole('button', { name: 'Save changes' }).click()
      await expect.poll(() => f.data.appointment_requests[0].status).toBe(status)
      await guest.reload()
      await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
      await expect(guest.locator('.ndjc-bookings-list-items').getByText(label === 'No-show' ? 'No show' : label, { exact: true }).first()).toBeVisible()
    } finally { await gc.close() }
  })
}

test('G-X43 商家放弃改期后原预约保持且不写入', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.appointment_requests.push(booking('draft-booking', 'confirmed'))
  await calendar(page)
  await page.getByRole('button', { name: /Booking Guest/ }).click()
  await page.getByRole('button', { name: '11:00', exact: true }).click()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await page.getByRole('dialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Discard' }).click()
  expect(f.data.appointment_requests[0].preferred_time).toBe('10:00')
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_save_booking_changes')).toHaveLength(0)
})

test('G-BOOKSET-01 G-X56 预约窗口、间隔和提醒模式保存', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.appointment_requests.push(booking('old-booking', 'confirmed'))
  f.data.fixture_deposits = [{ booking_id: 'old-booking', state: 'paid', amount_minor: 1000, currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByRole('button', { name: 'Appointment booking', exact: true })).toBeVisible()
  await chooseSelectValue(page.getByLabel('Booking window'), '3')
  await expect(page.getByRole('combobox', { name: 'Booking window' })).toHaveAttribute('data-value', '3')
  await page.locator('section.ndjc-admin-booking-settings-section').filter({ hasText: 'Slot interval' }).getByRole('button', { name: '60 min', exact: true }).click()
  await chooseSelectValue(page.getByLabel('Booking reminders'), '24h')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => f.data.appointment_settings[0]?.booking_window_days).toBe(3)
  expect(f.data.appointment_settings[0]).toMatchObject({ slot_interval_minutes: 60, reminder_mode: '24h' })
  expect(f.data.fixture_deposits[0].cancel_notice_hours).toBe(24)
})

test('G-EMP-02 G-EMP-03 @EMP-02 修改员工服务与停用后保存', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Add employee' }).click()
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Hair specialist')
  await page.getByRole('button', { name: 'All services' }).click()
  await page.getByRole('button', { name: 'Test Haircut', exact: true }).click()
  await page.getByRole('button', { name: 'Save employee' }).click()
  await page.getByRole('button', { name: /^Hair specialist.*View schedule/ }).click()
  await page.getByRole('button', { name: 'Test Haircut', exact: true }).click()
  await page.getByRole('button', { name: 'Active', exact: true }).click()
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => f.data.store_employees[0].active).toBe(false)
  expect(f.data.store_employees[0].service_ids).not.toContain('dish-hair')
})

test('G-MYBOOK-02 G-MYBOOK-04 商家改期和顾客取消后商家日历回读', async ({ browser, context, page }) => {
  test.setTimeout(120_000)
  const f = await installBusinessFixture(context)
  f.data.appointment_requests.push(booking('change-booking', 'confirmed'))
  const gc = await browser.newContext()
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await customerBookings(guest)
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByRole('button', { name: 'Reschedule booking' })).toHaveCount(0)
    await calendar(page)
    await page.getByRole('button', { name: /Booking Guest/ }).click()
      await page.getByRole('button', { name: '11:00', exact: true }).click()
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect.poll(() => f.data.appointment_requests[0].preferred_time).toBe('11:00')
    await calendar(page)
    await expect(page.getByRole('button', { name: /Booking Guest/ })).toBeVisible()
    await guest.reload()
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await guest.getByRole('checkbox', { name: 'Cancel this booking' }).click()
    await guest.getByRole('button', { name: 'Submit change' }).click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
    await calendar(page)
    await expect(page.getByRole('button', { name: /Booking Guest/ })).toHaveCount(0)
    expect(f.data.appointment_requests[0].cancelled_by).toBe('customer')
  } finally { await gc.close() }
})

test('G-X50 复制预约联系方式不写入预约', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.appointment_requests.push(booking('contact-booking', 'confirmed'))
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await calendar(page)
  await page.getByRole('button', { name: /Booking Guest/ }).click()
  const before = structuredClone(f.data.appointment_requests)
  await page.getByRole('button', { name: /Copy.*contact/i }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('guest@example.test')
  expect(f.data.appointment_requests).toEqual(before)
})

test('G-APPT-03 G-EMP-02 G-EMP-03 @APPT-03 员工解绑或停用后顾客可用时段更新', async ({ browser, context, page }) => {
  test.setTimeout(120_000)
  const f = await installBusinessFixture(context)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '17:00' }))
  f.data.store_employees.push(
    { id: 'hair-employee', store_id: fixtureStore, name: 'Hair specialist', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts, date_exceptions: [] },
    { id: 'care-employee', store_id: fixtureStore, name: 'Care specialist', active: true, service_ids: ['dish-care'], weekly_schedule: shifts, date_exceptions: [] }
  )
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  const open = async () => {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
  }
  try {
    await open()
    await expect(guest.getByLabel('Employee', { exact: true })).toHaveCount(0)
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toBeVisible()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: /^Hair specialist.*View schedule/ }).click()
    await page.getByRole('button', { name: 'Test Haircut', exact: true }).click()
    await page.getByRole('button', { name: 'Active', exact: true }).click()
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => f.data.store_employees[0].active).toBe(false)
    await open()
    await expect(guest.getByRole('button', { name: /Today/ }).first()).toBeDisabled()
  } finally { await gc.close() }
})

test('G-EMP-04 @EMP-04 员工休息日期保存后重新打开保持', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Add employee' }).click()
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Schedule employee')
  await page.getByRole('button', { name: 'Add date' }).click()
  await selectDate(page, page.getByLabel('Date *', { exact: true }), tomorrow)
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => f.data.store_employees.length).toBe(1)
  expect(f.data.store_employees[0].date_exceptions).toEqual([{ date: tomorrow, kind: 'off' }])
  await page.getByRole('button', { name: /^Schedule employee.*View schedule/ }).click()
  await expect(page.getByLabel('Date *', { exact: true })).toContainText(tomorrow)
})
