import { openSelectOptions, chooseSelectValue } from './select-field-helper'
import { test, expect } from '@playwright/test'
import { selectDate } from './date-picker-helper'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-APPT-03 G-EMP-04 G-X59 员工排班与服务变更后时段和订金重新读取', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const today = new Date().toISOString().slice(0, 10)
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '17:00' }))
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'hair-employee', store_id: fixtureStore, name: 'Hair specialist', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts, date_exceptions: [] },
    { id: 'care-employee', store_id: fixtureStore, name: 'Care specialist', active: true, service_ids: ['dish-care'], weekly_schedule: shifts, date_exceptions: [] }
  )
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }, { dish_id: 'dish-care', amount_minor: 2200 }]
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  const guestFixture = await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  await guest.clock.setFixedTime(new Date(today + 'T00:00:00Z'))
  const open = async (name: string) => {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText(name, { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
  }
  try {
    await open('Test Haircut')
    const employee = guest.getByRole('combobox', { name: 'Employee', exact: true })
    await chooseSelectValue(employee, 'hair-employee')
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await expect(guest.getByText(/15.00 USD/).first()).toBeVisible()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toBeVisible()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: /^Hair specialist.*View schedule/ }).click()
    await page.getByRole('button', { name: 'Add date' }).click()
    await selectDate(page, page.getByLabel('Date *', { exact: true }), today)
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => (f.data.store_employees[0].date_exceptions as { date: string }[]).some(e => e.date === today)).toBe(true)
    await open('Test Haircut')
    await chooseSelectValue(employee, 'hair-employee')
    await expect.poll(() => guestFixture.requests.some(r => r.path.endsWith('/ndjc_employee_booking_slots') &&
      (r.body as { p_employee_id?: string })?.p_employee_id === 'hair-employee')).toBe(true)
    await expect(guest.getByRole('button', { name: /Today/ }).first()).toBeDisabled()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toHaveCount(0)
    await open('Test Facial')
    const employeeOptions = await openSelectOptions(employee)
    await openSelectOptions(employee)
    await expect(employeeOptions.getByRole('option', { name: 'Care specialist' })).toHaveCount(1)
    await expect(employeeOptions.getByRole('option', { name: 'Hair specialist' })).toHaveCount(0)
    await chooseSelectValue(employee, 'care-employee')
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await expect(guest.getByText(/22.00 USD/).first()).toBeVisible()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toBeVisible()
    expect(guestFixture.requests.some(r => r.path === '/functions/v1/booking_payments' &&
      (r.body as { action?: string; dishId?: string })?.action === 'quote' &&
      (r.body as { dishId?: string })?.dishId === 'dish-care')).toBe(true)
  } finally { await gc.close() }
})

test('G-MYBOOK-04 商家改期后顾客看到新时段且旧预约身份不变', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'merchant-move', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Move guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect(guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first()).toBeVisible()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('button', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await page.getByText('Test Haircut', { exact: true }).first().click()
    await page.getByRole('button', { name: 'Reschedule booking' }).click()
    await page.getByRole('button', { name: '11:00', exact: true }).click()
    await page.getByRole('button', { name: 'Save new time' }).click()
    await expect.poll(() => f.data.appointment_requests[0].preferred_time).toBe('11:00')
    expect(f.data.appointment_requests[0]).toMatchObject({ id: 'merchant-move', client_id: defaultGuestId, status: 'confirmed' })
    await guest.reload()
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first().click()
    await expect(guest.getByText(/11:00/).first()).toBeVisible()
  } finally { await gc.close() }
})
