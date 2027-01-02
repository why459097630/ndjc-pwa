import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue } from './select-field-helper'

async function openBooking(page: Page) {
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByLabel('Employee', { exact: true })).toHaveCount(0)
}

async function submit(page: Page) {
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Automatic guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await expect(page.getByRole('button', { name: '10:30', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
}

function addEmployees(data: Record<string, Record<string, unknown>[]>) {
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '10:30' }))
  data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  data.store_employees.push(
    { id: 'a-care', store_id: fixtureStore, name: 'Care', active: true, service_ids: ['dish-care'], weekly_schedule: shifts },
    { id: 'b-hair', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts },
    { id: 'c-hair', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts },
    { id: 'a-archived', store_id: fixtureStore, name: 'Archived', active: false, is_archived: true, weekly_schedule: shifts })
}

test('@APPT-03 游客普通预约自动分配，商家可改派且无可用员工时不可预约', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  addEmployees(f.data)
  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  const guestFixture = await installBusinessFixture(guestContext, { sharedData: f.data })
  const guest = await guestContext.newPage()
  try {
    await openBooking(guest)
    await submit(guest)
    await expect.poll(() => f.data.appointment_requests[0]?.employee_id).toBe('b-hair')
    const request = guestFixture.requests.find(r => r.path.endsWith('/ndjc_submit_booking'))
    expect((request?.body as { p_payload: object }).p_payload).not.toHaveProperty('employee_id')
    await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('tab', { name: 'List', exact: true }).click()
    await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await chooseSelectValue(page.getByLabel('Assign employee'), 'c-hair')
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect.poll(() => f.data.appointment_requests[0]?.employee_id).toBe('c-hair')
    f.data.store_employees[1].active = false
    f.data.store_employees[2].active = false
    await openBooking(guest)
    await expect(guest.getByRole('button', { name: /Today/ }).first()).toBeDisabled()
    await expect(guest.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  } finally { await guestContext.close() }
})

test('@APPT-03 订金预约同样自动分配员工且结账不传员工选择', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  addEmployees(f.data)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
  await page.route('https://www.sandbox.paypal.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>PayPal checkout</p>' }))
  await openBooking(page)
  await submit(page)
  await expect(page.getByText('PayPal checkout')).toBeVisible()
  expect(f.data.appointment_requests[0].employee_id).toBe('b-hair')
  const checkout = f.requests.find(r => r.path === '/functions/v1/booking_payments' &&
    (r.body as { action?: string })?.action === 'checkout')
  expect(checkout?.body).not.toHaveProperty('employeeId')
})
