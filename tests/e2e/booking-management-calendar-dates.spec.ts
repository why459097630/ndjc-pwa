import { test, expect, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue } from './select-field-helper'

test.use({ timezoneId: 'UTC' })
const endpoint = '/rest/v1/rpc/ndjc_appointment_calendar_dates'
const today = '2026-12-15'
const past = '2026-11-08'
const future = '2027-01-09'

function seed(data: Record<string, Record<string, unknown>[]>) {
  data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true, store_time_zone: 'UTC' })
  data.store_employees.push(
    { id: 'e1', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] },
    { id: 'e2', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-care'] }
  )
  for (const [id, date, client, employee, status, service] of [
    ['past', past, defaultGuestId, 'e1', 'completed', 'Test Haircut'],
    ['today', today, defaultGuestId, 'e1', 'confirmed', 'Test Haircut'],
    ['future', future, defaultGuestId, 'e2', 'pending', 'Test Facial'],
    ['other', '2026-12-20', 'other-client', 'e2', 'confirmed', 'Test Facial']
  ]) data.appointment_requests.push({
    id, store_id: fixtureStore, client_id: client, employee_id: employee, status, service_title: service,
    customer_name: 'Customer ' + id, preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC',
    created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z'
  })
}
async function start(page: Page, merchant: boolean) {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  if (merchant) {
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
  } else await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
}
async function openCalendar(page: Page) {
  await page.getByRole('button', { name: 'Open calendar filter' }).click()
  return page.getByRole('dialog', { name: 'Select date' })
}
async function pickStatus(page: Page, name: string) {
  await page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  }).getByRole('button', { name, exact: true }).click()
}

for (const merchant of [true, false]) {
  test((merchant ? '商家' : '游客') + '预约日历跨月选择、空日期禁用与清除', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    seed(f.data)
    await start(page, merchant)
    if (!merchant) await expect(page.getByRole('button', { name: 'History', exact: true })).toHaveCount(0)
    const dialog = await openCalendar(page)
    await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
    await expect(dialog.getByRole('button', { name: '2026-12-16' })).toBeDisabled()
    if (merchant) await expect(dialog.getByRole('button', { name: '2026-12-20' })).toBeEnabled()
    else await expect(dialog.getByRole('button', { name: '2026-12-20' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Previous month' }).click()
    await expect(dialog.getByRole('button', { name: past })).toBeEnabled()
    await dialog.getByRole('button', { name: past }).click()
    await expect.poll(() => f.requests.some(r => r.path.includes('appointment') && (r.body as any)?.p_date === past)).toBeTruthy()
    await page.getByRole('button', { name: 'Open calendar filter' }).click()
    await expect(dialog.getByRole('button', { name: past })).toHaveAttribute('aria-pressed', 'true')
    expect(f.requests.filter(r => r.path === endpoint).length).toBe(1)
    await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    const again = await openCalendar(page)
    await again.getByRole('button', { name: 'Next month' }).click()
    await again.getByRole('button', { name: future }).click()
    await expect.poll(() => f.requests.some(r => r.path.includes('appointment') && (r.body as any)?.p_date === future)).toBeTruthy()
  })
}

test('商家员工和状态筛选影响可选日期，Day 与 Week 保持独立', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, true)
  await chooseSelectValue(page.getByLabel('Filter by staff'), 'e1')
  await pickStatus(page, 'Confirmed')
  const dialog = await openCalendar(page)
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: '2026-12-20' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Previous month' }).click()
  await expect(dialog.getByRole('button', { name: past })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Today' })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Today' }).click()
  await page.getByRole('tab', { name: 'Day' }).click()
  await page.getByRole('button', { name: 'Go to date' }).click()
  await expect(dialog.getByRole('button', { name: '2026-12-16' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('tab', { name: 'Week' }).click()
  await expect(page.getByRole('button', { name: 'Next week' })).toBeVisible()
  expect(f.requests.some(r => r.path === endpoint && (r.body as any)?.p_employee === 'e1' &&
    (r.body as any)?.p_status === 'confirmed')).toBeTruthy()
})

test('日期查询失败可重试，关闭后的旧响应不会覆盖新筛选', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, false)
  f.failNext('POST', endpoint)
  const dialog = await openCalendar(page)
  await expect(dialog.getByRole('alert')).toContainText('Unable to load booking dates.')
  await expect(dialog.getByRole('button', { name: today })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.clock.setFixedTime(new Date('2026-12-15T12:01:01Z'))
  const release = f.holdNext('POST', endpoint)
  try {
    await openCalendar(page)
    await expect.poll(() => f.requests.filter(r => r.path === endpoint).length).toBe(3)
    await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
    await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
    await pickStatus(page, 'Confirmed')
    await openCalendar(page)
    await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
    await dialog.getByRole('button', { name: 'Next month' }).click()
    await expect(dialog.getByRole('button', { name: future })).toBeDisabled()
    release()
    await expect(dialog.getByRole('button', { name: future })).toBeDisabled()
  } finally { release() }
})

for (const merchant of [true, false]) {
  test((merchant ? '商家' : '游客') + '服务筛选限制日期并支持键盘关闭', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    seed(f.data)
    await start(page, merchant)
    await page.locator('.ndjc-appointment-filter-row').filter({
      has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Item$/ })
    }).getByRole('button', { name: 'Test Facial', exact: true }).click()
    const dialog = await openCalendar(page)
    await expect(dialog.getByRole('button', { name: today })).toBeDisabled()
    await expect(dialog.getByRole('button', { name: 'Today' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Next month' }).click()
    await expect(dialog.getByRole('button', { name: future })).toBeEnabled()
    if (!merchant) {
      await dialog.getByRole('button', { name: future }).click()
      await expect.poll(() => f.requests.some(r => r.path.endsWith('/ndjc_appointment_list_page') &&
        (r.body as any)?.p_date === future && (r.body as any)?.p_service === 'Test Facial')).toBeTruthy()
      await page.getByRole('button', { name: 'Open calendar filter' }).click()
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Open calendar filter' })).toBeFocused()
  })
}

test('过期日期先显示缓存，后台刷新失败后保留数据并可重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, false)
  const dialog = await openCalendar(page)
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.clock.setFixedTime(new Date('2026-12-15T12:01:01Z'))
  f.failNext('POST', endpoint)
  await openCalendar(page)
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await expect(dialog.getByRole('alert')).toContainText('Showing saved dates')
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => f.requests.filter(r => r.path === endpoint).length).toBe(3)
})

test('商家修改预约后使日期缓存失效', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await start(page, true)
  const dialog = await openCalendar(page)
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await page.getByRole('button', { name: /Customer today/ }).click()
  await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('dialog', { name: 'Cancel this appointment?' }).getByRole('button', { name: 'Cancel appointment' }).click()
  await expect.poll(() => f.data.appointment_requests.find(row => row.id === 'today')?.status).toBe('cancelled')
  await expect(page.getByRole('tab', { name: 'Day', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await openCalendar(page)
  await expect(dialog.getByRole('button', { name: today })).toBeEnabled()
  await expect.poll(() => f.requests.filter(r => r.path === endpoint).length).toBe(2)
})
