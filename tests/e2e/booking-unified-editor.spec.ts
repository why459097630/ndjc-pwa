import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue } from './select-field-helper'

async function openEditor(context: BrowserContext, page: Page, withConflict = false) {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  const nextDate = new Date(Date.parse(date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'hair-a', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] },
    { id: 'hair-b', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-hair'] }
  )
  f.data.appointment_requests.push({
    id: 'unified-editor', store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Test Haircut', customer_name: 'Editor guest', customer_contact: 'guest@example.test',
    preferred_date: date, preferred_time: '10:00', employee_id: 'hair-a',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'pending',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })
  if (withConflict) f.data.appointment_requests.push({
    id: 'employee-conflict', store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Other booking', customer_name: 'Other guest', employee_id: 'hair-a',
    preferred_date: date, preferred_time: '11:00', booking_start_local: date + 'T11:00:00',
    booking_end_local: date + 'T11:30:00', status: 'confirmed'
  })
  f.data.fixture_deposits = [{ booking_id: 'unified-editor', state: 'paid', amount_minor: 1000,
    currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  const schedule = page.locator('.ndjc-appointment-reschedule-section')
  await expect(schedule.getByRole('button', { name: '10:00', exact: true })).toHaveAttribute('aria-pressed', 'true')
  return { f, date, nextDate, schedule }
}

test('日期时间员工状态一次保存，定金预览随草稿更新 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, date, nextDate, schedule } = await openEditor(context, page)
  const save = page.getByRole('button', { name: 'Save changes', exact: true })
  await expect(save).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save new time' })).toHaveCount(0)
  const deadline = schedule.getByRole('status').filter({ hasText: /Full-refund deadline:/ })
  const initialDeadline = await deadline.innerText()
  await chooseSelectValue(page.getByLabel('Assign employee'), 'hair-b')
  await schedule.locator('.ndjc-appointment-date-row button').nth(1).click()
  await expect(save).toBeDisabled()
  await schedule.getByRole('button', { name: '11:00', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmed', exact: true }).click()
  await expect(deadline).not.toHaveText(initialDeadline)
  expect(f.data.appointment_requests[0]).toMatchObject({ preferred_date: date, preferred_time: '10:00',
    employee_id: 'hair-a', status: 'pending' })
  expect(f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes'))).toHaveLength(0)
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_save_booking_changes')
  try {
    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    await expect.poll(() => f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes')).length).toBe(1)
  } finally { release() }
  await expect.poll(() => f.data.appointment_requests[0]).toMatchObject({
    preferred_date: nextDate, preferred_time: '11:00', employee_id: 'hair-b', status: 'confirmed'
  })
  const calls = f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes'))
  expect(calls).toHaveLength(1)
  expect(calls[0].body).toMatchObject({ p_preferred_date: nextDate, p_preferred_time: '11:00',
    p_employee_id: 'hair-b', p_status: 'confirmed' })
  expect(f.requests.filter(r => r.path.endsWith('/ndjc_reschedule_booking'))).toHaveLength(0)
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  expect(f.requests.filter(r => r.path.endsWith('/send_push') &&
    (r.body as { type?: string })?.type === 'appointment_status')).toHaveLength(1)
})

test('未保存返回可留在页面或放弃，主页也提示 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, schedule } = await openEditor(context, page)
  await schedule.getByRole('button', { name: '11:00', exact: true }).click()
  const nav = page.getByRole('navigation', { name: 'Page navigation' })
  await nav.getByRole('button', { name: 'Back' }).click()
  const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' })
  await dialog.getByRole('button', { name: 'Stay' }).click()
  await expect(schedule.getByRole('button', { name: '11:00' })).toHaveAttribute('aria-pressed', 'true')
  await nav.getByRole('button', { name: 'Home' }).click()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  expect(f.data.appointment_requests[0].preferred_time).toBe('10:00')
  expect(f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes'))).toHaveLength(0)
})

test('保存遇到时段冲突保留全部草稿并可改选重试 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, date, schedule } = await openEditor(context, page)
  await schedule.getByRole('button', { name: '11:00', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmed', exact: true }).click()
  f.data.appointment_requests.push({ ...f.data.appointment_requests[0], id: 'busy',
    customer_name: 'Other guest', preferred_time: '11:00',
    booking_start_local: date + 'T11:00:00', booking_end_local: date + 'T11:30:00' })
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.ndjc-booking-details-page').getByRole('alert')).toContainText('Unable to save')
  await expect(schedule.getByRole('button', { name: '11:00' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Confirmed', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(f.data.appointment_requests[0]).toMatchObject({ preferred_time: '10:00', status: 'pending' })
  f.data.appointment_requests.pop()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect.poll(() => f.data.appointment_requests[0]).toMatchObject({ preferred_time: '11:00', status: 'confirmed' })
})

test('预约版本过期不覆盖云端记录，放弃后重新打开读取最新数据 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, schedule } = await openEditor(context, page)
  await schedule.getByRole('button', { name: '11:00', exact: true }).click()
  f.data.appointment_requests[0].updated_at = new Date(Date.now() + 60000).toISOString()
  f.data.appointment_requests[0].status = 'confirmed'
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.ndjc-booking-details-page').getByRole('alert')).toContainText('Unable to save')
  expect(f.data.appointment_requests[0]).toMatchObject({ preferred_time: '10:00', status: 'confirmed' })
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await page.getByRole('dialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Discard' }).click()
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Confirmed', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
})

test('不可用时段显示禁用，改派员工后重新校验可用性 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, schedule } = await openEditor(context, page, true)
  const occupied = schedule.getByRole('button', { name: '11:00', exact: true })
  await expect(occupied).toBeDisabled()
  await chooseSelectValue(page.getByLabel('Assign employee'), 'hair-b')
  await expect(occupied).toBeEnabled()
  await chooseSelectValue(page.getByLabel('Assign employee'), 'hair-a')
  await expect(occupied).toBeDisabled()
  expect(f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes'))).toHaveLength(0)
})

test('未来预约不能标记 No-show，取消时丢弃改期草稿 @BOOKADMIN-07', async ({ context, page }) => {
  test.setTimeout(120000)
  const { f, schedule } = await openEditor(context, page)
  await expect(page.getByText('No-show: Available once the appointment starts.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'No show', exact: true })).toBeDisabled()
  await expect(page.getByText(/Cancelling a paid booking automatically refunds/)).toBeVisible()
  await schedule.getByRole('button', { name: '11:00', exact: true }).click()
  await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
  await expect(schedule).toBeVisible()
  await expect(schedule.getByRole('button', { name: '11:00', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect.poll(() => f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes')).length).toBe(1)
  const calls = f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes'))
  expect(calls[0].body).toMatchObject({ p_status: 'cancelled' })
  expect(calls[0].body).not.toHaveProperty('p_preferred_date')
  expect(calls[0].body).not.toHaveProperty('p_preferred_time')
  expect(f.data.appointment_requests[0].preferred_time).toBe('10:00')
})

test('预约详情状态选项与管理筛选顺序、文案和颜色一致', async ({ context, page }) => {
  await openEditor(context, page)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  const filter = page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: /^Status$/ })
  })
  const names = ['Pending', 'Confirmed', 'Completed', 'No show', 'Merchant canceled']
  const colors = new Map<string, string>()
  for (const name of names) {
    const option = filter.getByRole('button', { name, exact: true })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => option.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/)
    colors.set(name, await option.evaluate(el => getComputedStyle(el).backgroundColor))
  }
  await filter.getByRole('button', { name: 'All', exact: true }).click()
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  const detail = page.locator('.ndjc-appointment-detail-content')
  const options = detail.locator('.ndjc-appointment-detail-action-card button.ndjc-option-chip')
  await expect(options).toHaveText(names)
  for (const name of names) {
    const option = detail.getByRole('button', { name, exact: true })
    if (await option.isEnabled()) {
      await option.click()
      await expect(option).toHaveCSS('background-color', colors.get(name)!)
    }
  }
  await expect(detail.locator('.ndjc-pill-badge').filter({ hasText: /^Pending$/ }))
    .toHaveCSS('background-color', colors.get('Pending')!)
})

test('切换预约状态保持日期时间和员工区域位置，终态禁用后可恢复', async ({ context, page }) => {
  await openEditor(context, page)
  const schedule = page.locator('.ndjc-appointment-reschedule-section')
  const date = schedule.locator('.ndjc-appointment-date-row')
  const time = schedule.locator('.ndjc-appointment-time-grid')
  await expect(date.getByRole('button').first()).toBeEnabled()
  const positions = () => page.locator('.ndjc-appointment-detail-content').evaluate(root => {
    const top = root.getBoundingClientRect().top
    return ['.ndjc-appointment-reschedule-section', '.ndjc-appointment-date-row',
      '.ndjc-appointment-time-grid', '.ndjc-appointment-detail-action-card'].map(selector => {
      const rect = root.querySelector(selector)!.getBoundingClientRect()
      return { top: Math.round(rect.top - top), height: Math.round(rect.height) }
    })
  })
  const before = await positions()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(date.getByRole('button').first()).toBeDisabled()
  await expect(time.getByRole('button').first()).toBeDisabled()
  await expect(page.getByRole('combobox', { name: 'Assign employee' })).toBeDisabled()
  expect(await positions()).toEqual(before)
  await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
  await expect(date.getByRole('button').first()).toBeDisabled()
  expect(await positions()).toEqual(before)
  await page.getByRole('button', { name: 'Pending', exact: true }).click()
  await expect(date.getByRole('button').first()).toBeEnabled()
  await expect(time.getByRole('button').first()).toBeEnabled()
  await expect(page.getByRole('combobox', { name: 'Assign employee' })).toBeEnabled()
})
