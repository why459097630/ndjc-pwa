import { test, expect, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, type Row } from './business-fixture'
import { chooseSelectValue } from './select-field-helper'

test.use({ timezoneId: 'UTC' })
const today = '2026-12-15'
const future = '2026-12-18'
const cancelled = '2026-12-19'
const other = '2026-12-20'

function seed(data: Record<string, Row[]>) {
  data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true, store_time_zone: 'UTC' })
  data.store_employees.push(
    { id: 'e1', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] },
    { id: 'e2', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-care'] }
  )
  function add(id: string, date: string, status: string, service: string, employee: string, client = defaultGuestId) {
    data.appointment_requests.push({
      id, store_id: fixtureStore, client_id: client, employee_id: employee, status,
      cancelled_by: status === 'cancelled' ? 'merchant' : null, service_title: service,
      customer_name: 'Guest ' + id, customer_contact: 'guest@example.test',
      preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
      booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
      created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z'
    })
  }
  for (let i = 0; i < 25; i++) add('hair-' + i, future, 'confirmed', 'Test Haircut', 'e1')
  add('today', today, 'pending', 'Test Haircut', 'e1')
  add('cancelled', cancelled, 'cancelled', 'Test Haircut', 'e1')
  add('other', other, 'confirmed', 'Test Facial', 'e2', 'other-client')
}

async function start(page: Page, merchant: boolean) {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  if (merchant) {
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
  } else await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
}
async function pick(page: Page, row: string, value: string) {
  await page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: new RegExp('^' + row + '$') })
  }).getByRole('button', { name: value, exact: true }).click()
}
function filterRow(page: Page, row: string) {
  return page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: new RegExp('^' + row + '$') })
  })
}
async function calendar(page: Page, label = 'Open calendar filter') {
  await page.getByRole('button', { name: label }).click()
  return page.getByRole('dialog', { name: 'Select date' })
}
async function scrollBookings(page: Page, merchant: boolean) {
  const list = page.locator(merchant ? '.ndjc-admin-appointments-list-layer' : '.ndjc-bookings-list')
  const box = await list.boundingBox()
  if (!box) throw new Error('Booking list is not visible')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.75)
  await page.mouse.wheel(0, 100000)
}

test('游客保留日期和服务组合并按筛选结果分页', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, false)
  await pick(page, 'Status', 'Confirmed')
  await pick(page, 'Item', 'Test Haircut')
  const dialog = await calendar(page)
  await dialog.getByRole('button', { name: future }).click()
  const rows = page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })
  await expect.poll(() => rows.count()).toBe(10)
  await scrollBookings(page, false)
  await expect.poll(() => rows.count()).toBe(20)
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_appointment_list_page') &&
    (r.body as any)?.p_date === future && (r.body as any)?.p_status === 'confirmed' &&
    (r.body as any)?.p_service === 'Test Haircut' && (r.body as any)?.p_offset === 10)).toBeTruthy()
  await pick(page, 'Status', 'Pending')
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_appointment_list_page') &&
    (r.body as any)?.p_date === future && (r.body as any)?.p_status === 'pending' &&
    (r.body as any)?.p_service === 'Test Haircut' && (r.body as any)?.p_offset === 0)).toBeTruthy()
  await expect(page.getByText('No bookings yet')).toBeVisible()
  await pick(page, 'Status', 'Confirmed')
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(10)
})

test('商家员工日期与 List Day Week 联动并保留服务和状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, true)
  await expect(filterRow(page, 'Date').getByRole('button', { name: 'Dec 20', exact: true })).toBeVisible()
  await chooseSelectValue(page.getByLabel('Filter by staff'), 'e1')
  await expect(filterRow(page, 'Date').getByRole('button', { name: 'Dec 20', exact: true })).toHaveCount(0)
  await pick(page, 'Status', 'Confirmed')
  await pick(page, 'Item', 'Test Haircut')
  const dialog = await calendar(page)
  await expect(dialog.getByRole('button', { name: future })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: cancelled })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: other })).toBeDisabled()
  await dialog.getByRole('button', { name: future }).click()
  const rows = page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true })
  await expect.poll(() => rows.count()).toBe(20)
  await scrollBookings(page, true)
  await expect.poll(() => rows.count()).toBe(25)
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_merchant_appointment_employee_page') &&
    (r.body as any)?.p_date === future && (r.body as any)?.p_employee === 'e1' &&
    (r.body as any)?.p_status === 'confirmed' && (r.body as any)?.p_service === 'Test Haircut' &&
    (r.body as any)?.p_offset === 20)).toBeTruthy()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  const grid = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(grid.getByRole('button', { name: /Guest hair-0/ })).toBeVisible()
  const dayDialog = await calendar(page, 'Go to date')
  await expect(dayDialog.getByRole('button', { name: future })).toHaveAttribute('aria-pressed', 'true')
  await dayDialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(grid.getByRole('button', { name: /Guest hair-0/ })).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_merchant_appointment_employee_page') &&
    (r.body as any)?.p_date === '2026-12-21' && (r.body as any)?.p_employee === 'e1' &&
    (r.body as any)?.p_status === 'confirmed' && (r.body as any)?.p_service === 'Test Haircut')).toBeTruthy()
})

test('商家日视图禁用仅取消日期，列表仍可查看取消记录', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, true)
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await expect(filterRow(page, 'Date').getByRole('button', { name: 'Dec 19', exact: true })).toHaveCount(0)
  const dayDialog = await calendar(page, 'Go to date')
  await expect(dayDialog.getByRole('button', { name: cancelled })).toBeDisabled()
  await expect(dayDialog.getByRole('button', { name: future })).toBeEnabled()
  await dayDialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await pick(page, 'Status', 'Merchant canceled')
  const listDialog = await calendar(page)
  await expect(listDialog.getByRole('button', { name: cancelled })).toBeEnabled()
  await listDialog.getByRole('button', { name: cancelled }).click()
  await expect(page.getByRole('button', { name: /Test Haircut.*Time/ })).toBeVisible()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await expect(page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  }).getByRole('button', { name: 'All', exact: true })).toBeVisible()
  await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_appointment_calendar_dates_v2') &&
    (r.body as any)?.p_calendar_only === true)).toBeTruthy()
})
