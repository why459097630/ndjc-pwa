import { test, expect, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openBooking(page: Page) {
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
}

test('员工停用后重新打开预约按剩余员工显示时段', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '17:00' }))
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'employee-a', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts },
    { id: 'employee-b', store_id: fixtureStore, name: 'Bo', active: true, service_ids: ['dish-hair'], weekly_schedule: shifts })
  await openBooking(page)
  await expect(page.getByLabel('Employee', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  f.data.store_employees[0].active = false
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await expect(page.getByRole('button', { name: '10:00', exact: true })).toBeVisible()
  const slotRequests = f.requests.filter(r => r.path.endsWith('/ndjc_booking_slots'))
  expect(slotRequests.length).toBeGreaterThan(0)
  expect(slotRequests[slotRequests.length - 1].body).not.toHaveProperty('p_employee_id')
  f.data.store_employees[1].active = false
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('button', { name: /Today/ }).first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
})

test('商品变化后预约展示最新商品并提交关联 ID', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  const dish = f.data.dishes.find(r => r.id === 'dish-hair')!
  Object.assign(dish, { name: 'Renamed Haircut', original_price: 35 })
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('Renamed Haircut', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect.poll(() => f.data.appointment_requests.length).toBe(1)
  expect(f.data.appointment_requests[0]).toMatchObject({ source_dish_id: 'dish-hair', service_title: 'Renamed Haircut' })
})

test('订金报价失败可重试且失败时不能提交', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.failAlways('POST', '/functions/v1/booking_payments')
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('button', { name: 'Retry booking details' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toHaveCount(0)
  f.clearFailure('POST', '/functions/v1/booking_payments')
  await page.getByRole('button', { name: 'Retry booking details' }).click()
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(0)
})

test('支付摘要失败显示未知并在刷新后恢复', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'paid-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_time_zone: 'UTC', status: 'confirmed',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'paid-booking', state: 'paid', amount_minor: 1000,
    currency: 'usd', refunded_minor: 0, cancel_notice_hours: 24 }]
  f.failAlways('POST', '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')
  const open = async () => {
    await page.goto('/pwa/' + fixtureStore)
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
  }
  await open()
  await expect(page.getByText(/Payment status unavailable/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reschedule booking' })).toHaveCount(0)
  f.clearFailure('POST', '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')
  await open()
  await expect(page.getByText(/10.00 USD · Paid/)).toBeVisible()
})

test('已付款的重复结算恢复预约列表', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
  await openBooking(page)
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  let checkoutCount = 0
  await page.route('**/api/booking-payments', async route => {
    if (route.request().postDataJSON()?.action === 'checkout') {
      checkoutCount++
      await route.fulfill({ json: { state: 'paid', bookingId: 'existing' } })
    } else await route.fallback()
  })
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText(/Deposit paid. Booking request sent/).first()).toBeVisible()
  expect(checkoutCount).toBe(1)
})

test('到期商户可查看预约与付款设置但不能修改', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_status: 'read_only', is_write_allowed: false,
    service_end_at: '2025-01-01T00:00:00Z', delete_at: '2028-01-01T00:00:00Z' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const adminHome = page.getByRole('button', { name: 'Open store admin' })
  await expect(adminHome.or(page.getByRole('button', { name: /^Employees|^Payment settings/ })).first()).toBeVisible()
  if (await adminHome.isVisible()) await adminHome.click()
  await page.getByRole('button', { name: /^Employees/ }).click()
  await expect(page.getByRole('button', { name: 'Add employee' })).toBeDisabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(adminHome.or(page.getByRole('button', { name: 'Payment settings' })).first()).toBeVisible()
  if (await adminHome.isVisible()) await adminHome.click()
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByRole('button', { name: 'Reload status' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Connect PayPal|Continue PayPal setup/ })).toHaveCount(0)
  expect(f.requests.filter(r => r.method !== 'GET' && (
    r.path === '/rest/v1/appointment_settings' || r.path === '/rest/v1/store_employees' ||
    (r.path === '/functions/v1/booking_payments' && (r.body as { action?: string })?.action === 'save_deposit_rules')
  ))).toHaveLength(0)
})
