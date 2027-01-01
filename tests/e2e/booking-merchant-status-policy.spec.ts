import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { selectDate } from './date-picker-helper'
import { chooseSelectValue } from './select-field-helper'

async function setup(context: BrowserContext, page: Page, paid = false, staff = false) {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  if (staff) {
    f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
    f.data.store_employees.push({ id: 'hair-a', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] })
  }
  f.data.appointment_requests.push({
    id: 'policy-booking', store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Test Haircut', customer_name: 'Policy Guest', customer_contact: 'guest@example.test',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
    ...(staff ? { employee_id: 'hair-a' } : {}), status: 'pending', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })
  if (paid) f.data.fixture_deposits = [{ booking_id: 'policy-booking', state: 'paid',
    amount_minor: 1000, currency: 'usd', cancel_notice_hours: 24 }]
  await page.clock.setFixedTime(new Date(date + 'T09:59:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  return { f, date }
}
async function refreshTime(page: Page, date: string, time: string) {
  await page.clock.setFixedTime(new Date(date + 'T' + time + 'Z'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
}
const option = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('状态选项随开始时间和宽限期更新，保存失败保留草稿', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, date } = await setup(context, page)
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  await expect(option(page, 'Confirmed')).toBeEnabled()
  await expect(option(page, 'Completed')).toBeDisabled()
  await expect(option(page, 'No show')).toBeDisabled()
  await option(page, 'Confirmed').click()
  await refreshTime(page, date, '10:00:00')
  await expect(option(page, 'Completed')).toBeEnabled()
  await expect(option(page, 'No show')).toBeDisabled()
  await expect(option(page, 'Save changes')).toBeDisabled()
  await refreshTime(page, date, '10:09:59')
  await expect(option(page, 'No show')).toBeDisabled()
  await refreshTime(page, date, '10:10:00')
  await expect(option(page, 'No show')).toBeEnabled()
  await option(page, 'No show').click()
  f.respondNext('POST', '/rest/v1/rpc/ndjc_save_booking_changes', 409, { code: '40001', message: 'Booking has changed' })
  await option(page, 'Save changes').click()
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to save' })).toBeVisible()
  await expect(option(page, 'No show')).toHaveAttribute('aria-pressed', 'true')
  expect(f.data.appointment_requests[0].status).toBe('pending')
  await option(page, 'Save changes').click()
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('no_show')
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  for (const name of ['Pending', 'Confirmed', 'Completed', 'No show', 'Merchant canceled', 'Save changes'])
    await expect(option(page, name)).toBeDisabled()
})

for (const view of ['Day', 'Week'] as const) {
  test(view + ' 取消确认及已付押金退款提示', async ({ context, page }) => {
    test.setTimeout(120000)
    const { f, date } = await setup(context, page, true, view === 'Week')
    await page.getByRole('tab', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    if (view === 'Week') {
      await chooseSelectValue(page.getByLabel('Filter by staff'), 'hair-a')
      await page.getByRole('tab', { name: 'Week', exact: true }).click()
    }
    await page.getByRole('button', { name: /Policy Guest/ }).click()
    await option(page, 'Merchant canceled').click()
    await expect(page.getByText('Merchant cancellation will initiate a full deposit refund.')).toBeVisible()
    await option(page, 'Save changes').click()
    const dialog = page.getByRole('dialog', { name: 'Cancel this appointment?' })
    await dialog.getByRole('button', { name: 'Go back' }).click()
    expect(f.data.appointment_requests[0].status).toBe('pending')
    await option(page, 'Save changes').click()
    await dialog.getByRole('button', { name: 'Cancel appointment' }).click()
    await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
    await expect.poll(() => f.data.fixture_deposits[0].state).toBe('refund_pending')
  })
}
