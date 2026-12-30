import { test, expect, type Page } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue, openSelectOptions } from './select-field-helper'

async function pick(page: Page, row: string, option: string) {
  await page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: new RegExp('^' + row + '$') })
  }).getByRole('button', { name: option, exact: true }).click()
}

test('预约状态配色、员工标签及日周与列表的状态范围', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push({ id: 'emp-max', store_id: fixtureStore, name: 'Max', active: true, service_ids: ['dish-hair'] })
  const statuses = [
    ['Pending', 'pending', null], ['Confirmed', 'confirmed', null], ['Completed', 'completed', null],
    ['No show', 'no_show', null], ['Merchant canceled', 'cancelled', 'merchant'], ['Customer canceled', 'cancelled', 'customer']
  ] as const
  for (const [index, [name, status, cancelledBy]] of statuses.entries()) {
    const hour = String(9 + index).padStart(2, '0')
    f.data.appointment_requests.push({
      id: 'color-' + index, store_id: fixtureStore, client_id: defaultGuestId, employee_id: 'emp-max',
      source_dish_id: 'dish-hair', service_title: 'Service ' + name, customer_name: 'Guest ' + name,
      preferred_date: date, preferred_time: hour + ':00', booking_start_local: date + 'T' + hour + ':00:00',
      booking_end_local: date + 'T' + hour + ':30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
      status, cancelled_by: cancelledBy, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  const list = page.locator('.ndjc-admin-appointments-list-items')
  const statusRow = page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  })
  for (const [name] of statuses) await expect(list.getByText(name, { exact: true }).first()).toBeVisible()
  await expect(list.getByText('Max', { exact: true }).first()).toHaveCSS('color', 'rgb(107, 70, 161)')
  await expect(statusRow.getByRole('button', { name: 'Pending' }).getByText('Pending')).toHaveCSS('color', 'rgb(180, 83, 9)')
  await pick(page, 'Status', 'Customer canceled')
  await expect(statusRow.getByRole('button', { name: 'Customer canceled' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await expect(statusRow.getByRole('button')).toHaveCount(4)
  await expect(statusRow.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(calendar.getByRole('button', { name: /Guest Pending/ })).toHaveCSS('background-color', 'rgb(248, 229, 189)')
  await expect(calendar.getByRole('button', { name: /Guest Confirmed/ })).toHaveCSS('background-color', 'rgb(216, 232, 250)')
  await expect(calendar.getByRole('button', { name: /Guest Completed/ })).toHaveCSS('background-color', 'rgb(213, 235, 221)')
  await expect(calendar.getByRole('button', { name: /Guest Confirmed/ })).toHaveCSS('border-top-width', '0px')
  await expect(calendar.getByRole('button', { name: /Guest Confirmed/ })).toHaveCSS('border-radius', '6px')
  await expect(calendar.getByRole('button', { name: /Guest No show|Guest Merchant canceled|Guest Customer canceled/ })).toHaveCount(0)
  await expect(page.getByText('Empty space may still be unavailable.')).toHaveCount(0)
  await expect(page.getByText('Time off / breaks', { exact: false })).toBeVisible()
  await pick(page, 'Status', 'Confirmed')
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(statusRow.getByRole('button', { name: 'Confirmed' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await expect(statusRow.getByRole('button', { name: 'Confirmed' })).toHaveAttribute('aria-pressed', 'true')
})

test('预约工作区三种视图保持员工宽度和筛选行高，日历按钮位于 View 行', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push({ id: 'emp-alex', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  const staff = page.getByLabel('Filter by staff')
  const tabs = page.getByRole('tablist', { name: 'Appointment view' })
  const row = (label: string) => page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: new RegExp('^' + label + '$') })
  })
  await tabs.getByRole('tab', { name: 'List' }).click()
  const listStaff = (await staff.boundingBox())!
  const listCalendar = (await page.getByRole('button', { name: 'Open calendar filter' }).boundingBox())!
  const dateRow = (await row('Date').boundingBox())!
  const viewRow = (await tabs.locator('..').locator('..').boundingBox())!
  const statusRow = (await row('Status').boundingBox())!
  const itemRow = (await row('Item').boundingBox())!
  const header = (await page.locator('.ndjc-admin-appointments-header-wrap').boundingBox())!
  expect(header.y + header.height - itemRow.y - itemRow.height).toBeCloseTo(12, 0)
  await tabs.getByRole('tab', { name: 'Day' }).click()
  const dayStaff = (await staff.boundingBox())!
  const dayCalendar = (await page.getByRole('button', { name: 'Go to date' }).boundingBox())!
  await tabs.getByRole('tab', { name: 'Week' }).click()
  const weekStaff = (await staff.boundingBox())!
  const weekRow = (await row('Week').boundingBox())!
  await expect(page.getByRole('button', { name: 'Go to date' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open calendar filter' })).toHaveCount(0)
  for (const box of [dayStaff, weekStaff]) {
    expect(box.x).toBeCloseTo(listStaff.x, 0)
    expect(box.width).toBeCloseTo(listStaff.width, 0)
    expect(box.height).toBeCloseTo(listStaff.height, 0)
  }
  expect(dayCalendar.x).toBeCloseTo(listCalendar.x, 0)
  expect(dayCalendar.width).toBeCloseTo(listCalendar.width, 0)
  expect(listCalendar.x + listCalendar.width).toBeCloseTo(listStaff.x + listStaff.width, 0)
  for (const box of [viewRow, listStaff, dateRow, weekRow, statusRow, itemRow]) {
    expect(box.height).toBeCloseTo(40, 0)
  }
  expect(weekRow.height).toBeCloseTo(dateRow.height, 0)
  expect((await tabs.boundingBox())!.height).toBeCloseTo(32, 0)
  expect(listCalendar.height).toBeCloseTo(40, 0)
  expect((await row('Week').getByRole('button', { name: 'This week' }).boundingBox())!.height).toBeCloseTo(24, 0)
})

test('后台预约工作区联动员工、日期、状态和服务筛选，切换视图保留筛选 @BOOKADMIN-02', async ({ context, page }) => {
  test.setTimeout(120000)
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'emp-alex', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair', 'dish-care'] },
    { id: 'emp-sam', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-hair', 'dish-care'] }
  )
  const base = { store_id: fixtureStore, client_id: defaultGuestId, preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(), source_dish_id: 'dish-hair', service_title: 'Test Haircut', status: 'pending' }
  f.data.appointment_requests.push(
    { ...base, id: 'ws-a', customer_name: 'Alex customer', employee_id: 'emp-alex' },
    { ...base, id: 'ws-b', customer_name: 'Sam customer', employee_id: 'emp-sam', status: 'confirmed' },
    { ...base, id: 'ws-u', customer_name: 'Unassigned customer' },
    { ...base, id: 'ws-c', customer_name: 'Care customer', employee_id: 'emp-alex',
      source_dish_id: 'dish-care', service_title: 'Test Facial', status: 'confirmed' },
    { ...base, id: 'ws-x', customer_name: 'Cancelled customer', employee_id: 'emp-alex', status: 'cancelled' }
  )
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  const employee = page.getByLabel('Filter by staff')
  await expect(page.getByText('Staff', { exact: true })).toBeVisible()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await chooseSelectValue(employee, 'unassigned')
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_merchant_appointment_employee_page') &&
    (r.body as any)?.p_employee === 'unassigned')).toBeTruthy()
  await expect(page.locator('.ndjc-admin-appointments-list-items')).toContainText('Unassigned')
  await chooseSelectValue(employee, 'emp-alex')
  await pick(page, 'Status', 'Confirmed')
  await pick(page, 'Item', 'Test Facial')
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await expect(calendar.getByRole('button', { name: /Care customer, Test Facial/ })).toBeVisible()
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toHaveCount(0)
  await pick(page, 'Item', 'Test Haircut')
  await expect(calendar.getByRole('button', { name: /Care customer/ })).toHaveCount(0)
  await expect(page.getByText('No appointments in this period')).toHaveCount(0)
  await pick(page, 'Status', 'Pending')
  await expect(calendar.getByRole('button', { name: /Alex customer, Test Haircut/ })).toBeVisible()
  await chooseSelectValue(employee, 'all')
  await pick(page, 'Status', 'All')
  await pick(page, 'Item', 'All')
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toBeVisible()
  await expect(calendar.getByRole('button', { name: /Cancelled customer/ })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(page.getByText('Last week', { exact: true })).toBeVisible()
  await expect(page.getByText('Next week', { exact: true })).toBeVisible()
  await expect(employee).toHaveAttribute('data-value', 'emp-alex')
  const options = await openSelectOptions(employee)
  await expect(options.getByRole('option', { name: 'All staff' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Go to date')).toHaveCount(0)
  await chooseSelectValue(employee, 'emp-sam')
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toBeVisible()
  await expect(calendar.getByRole('button', { name: /Alex customer/ })).toHaveCount(0)
  await pick(page, 'Status', 'Pending')
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toHaveCount(0)
  await pick(page, 'Status', 'Confirmed')
  await pick(page, 'Item', 'Test Haircut')
  await calendar.getByRole('button', { name: /Sam customer/ }).click()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'This week' }).click()
  await expect(calendar.getByRole('button', { name: /Sam customer/ })).toBeVisible()
  await chooseSelectValue(employee, 'emp-alex')
  await pick(page, 'Item', 'All')
  const status = page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  })
  await expect(status.getByRole('button')).toHaveCount(4)
  await expect(status.getByRole('button', { name: 'Merchant canceled' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await pick(page, 'Status', 'Merchant canceled')
  await expect(page.locator('.ndjc-admin-appointments-list-items')).toContainText('Merchant canceled')
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(status.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(calendar.getByRole('button', { name: /Cancelled customer/ })).toHaveCount(0)
})
