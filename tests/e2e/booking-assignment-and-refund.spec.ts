import { openSelectOptions, chooseSelectValue } from './select-field-helper'
import { selectDate } from './date-picker-helper'
import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, merchantEmail, merchantPassword, signIn } from './business-fixture'

test('G-BOOKADMIN-03 分配只列出可提供服务的员工并保存', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'hair-worker', store_id: fixtureStore, name: 'Hair worker', active: true, service_ids: ['dish-hair'] },
    { id: 'care-worker', store_id: fixtureStore, name: 'Care worker', active: true, service_ids: ['dish-care'] }
  )
  f.data.appointment_requests.push({ id: 'assign-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Assignment guest',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'confirmed',
    updated_at: new Date().toISOString(), created_at: new Date().toISOString() })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), date)
  await page.getByRole('button', { name: /Assignment guest/ }).click()
  const select = page.getByLabel('Assign employee')
  const selectOptions = await openSelectOptions(select)
  await expect(selectOptions.getByRole('option', { name: 'Hair worker' })).toHaveCount(1)
  await expect(selectOptions.getByRole('option', { name: 'Care worker' })).toHaveCount(0)
  await chooseSelectValue(select, 'hair-worker')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect.poll(() => f.data.appointment_requests[0].employee_id).toBe('hair-worker')
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  const password = page.getByPlaceholder('Enter password')
  await expect(password.or(page.getByRole('button', { name: /^Appointments/ }))).toBeVisible()
  if (await password.isVisible()) {
    await page.getByPlaceholder('Enter email').fill(merchantEmail)
    await password.fill(merchantPassword)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), date)
  await page.getByRole('button', { name: /Assignment guest/ }).click()
  await expect(page.getByLabel('Assign employee')).toHaveAttribute('data-value', 'hair-worker')
})

test('G-BOOKADMIN-04 商家取消已付订金预约后顾客看到退款处理中', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'paid-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Refund guest',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'confirmed',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'paid-booking', state: 'paid', amount_minor: 1500,
    currency: 'usd', cancel_notice_hours: 24 }]
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('tab', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await page.getByRole('button', { name: /Refund guest/ }).click()
    await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('dialog', { name: 'Cancel this appointment?' }).getByRole('button', { name: 'Cancel appointment' }).click()
    await expect.poll(() => f.data.fixture_deposits[0].state).toBe('refund_pending')
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByText(/15.00 USD · Refund pending/)).toBeVisible()
  } finally { await gc.close() }
})
