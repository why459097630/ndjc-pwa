import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue, openSelectOptions } from './select-field-helper'
import { selectDate } from './date-picker-helper'

async function setup(context: BrowserContext, page: Page, conflict = false, holdEmployees = false,
  beforeOpen?: (fixture: Awaited<ReturnType<typeof installBusinessFixture>>) => void) {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push(
    { id: 'hair-a', store_id: fixtureStore, name: 'Alex', active: true, service_ids: ['dish-hair'] },
    { id: 'hair-b', store_id: fixtureStore, name: 'Sam', active: true, service_ids: ['dish-hair'] },
    { id: 'care-c', store_id: fixtureStore, name: 'Taylor', active: true, service_ids: ['dish-care'] }
  )
  const booking = { id: 'unified-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Unified guest',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'pending',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  if (holdEmployees) Object.assign(booking, { employee_id: 'hair-a' })
  const release = holdEmployees ? f.holdNext('GET', '/rest/v1/store_employees') : () => {}
  f.data.appointment_requests.push(booking)
  if (conflict) f.data.appointment_requests.push({ ...booking, id: 'busy-booking',
    customer_name: 'Other guest', employee_id: 'hair-a', status: 'confirmed' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  beforeOpen?.(f)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  return { f, date, release }
}

test('列表详情一次保存员工和状态并防止重复提交 @BOOKADMIN-03', async ({ context, page }) => {
  const { f } = await setup(context, page)
  const list = page.locator('.ndjc-admin-appointments-list-items')
  await expect(list.locator('.ndjc-pill-badge--outline')).toHaveText('Unassigned')
  await expect(list.getByLabel('Assign employee')).toHaveCount(0)
  await expect(list.getByRole('button', { name: 'Assign', exact: true })).toHaveCount(0)
  await list.getByText('Test Haircut', { exact: true }).click()
  const save = page.getByRole('button', { name: 'Save changes', exact: true })
  await expect(save).toBeDisabled()
  const field = page.getByLabel('Assign employee')
  const options = await openSelectOptions(field)
  await expect(options.getByRole('option', { name: 'Taylor' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await chooseSelectValue(field, 'hair-a')
  await page.locator('.ndjc-booking-details-page').getByRole('button', { name: 'Confirmed', exact: true }).click()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_save_booking_changes')
  try {
    await save.click()
    await expect(page.getByRole('button', { name: 'Saving...', exact: true })).toBeDisabled()
    await expect.poll(() => f.requests.filter(r => r.path.endsWith('/ndjc_save_booking_changes')).length).toBe(1)
  } finally { release() }
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('confirmed')
  expect(f.data.appointment_requests[0].employee_id).toBe('hair-a')
  await expect.poll(() => f.requests.filter(r => r.path.endsWith('/send_push') &&
    (r.body as { type?: string })?.type === 'appointment_status').length).toBe(1)
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0)
  await expect(list.locator('.ndjc-pill-badge--positive')).toHaveText('Alex')
  await list.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByLabel('Assign employee')).toHaveAttribute('data-value', 'hair-a')
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
})

test('周表员工冲突时保留草稿并可改选重试 @BOOKADMIN-03', async ({ context, page }) => {
  const { f, date } = await setup(context, page)
  f.data.appointment_requests[0].employee_id = 'hair-b'
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), date)
  await chooseSelectValue(page.getByLabel('Filter by staff'), 'hair-b')
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await page.getByRole('button', { name: /Unified guest, Test Haircut/ }).click()
  const field = page.getByLabel('Assign employee')
  await chooseSelectValue(field, 'hair-a')
  await page.getByRole('button', { name: 'Confirmed', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled()
  f.data.appointment_requests.push({ ...f.data.appointment_requests[0], id: 'busy-booking',
    customer_name: 'Other guest', employee_id: 'hair-a', status: 'confirmed' })
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.ndjc-booking-details-page').getByRole('alert')).toContainText('Unable to save')
  await expect(field).toHaveAttribute('data-value', 'hair-a')
  expect(f.data.appointment_requests[0].status).toBe('pending')
  expect(f.data.appointment_requests[0].employee_id).toBe('hair-b')
  await chooseSelectValue(field, 'hair-b')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect.poll(() => f.data.appointment_requests[0].employee_id).toBe('hair-b')
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('confirmed')
})

test('日表仅改状态保留员工，终态不允许改分配 @BOOKADMIN-03', async ({ context, page }) => {
  const { f, date } = await setup(context, page)
  f.data.appointment_requests[0].employee_id = 'hair-a'
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), date)
  await page.getByRole('button', { name: /Unified guest, Test Haircut/ }).click()
  await page.locator('.ndjc-booking-details-page').getByRole('button', { name: 'Merchant canceled', exact: true }).click()
  await expect(page.getByLabel('Assign employee')).toBeDisabled()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.getByRole('dialog', { name: 'Cancel this appointment?' }).getByRole('button', { name: 'Cancel appointment' }).click()
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
  expect(f.data.appointment_requests[0].employee_id).toBe('hair-a')
  const request = f.requests.find(r => r.path.endsWith('/ndjc_save_booking_changes'))
  expect(request?.body).toMatchObject({ p_employee_id: null, p_status: 'cancelled' })
})

test('列表首屏显示员工姓名，不等待员工选择列表', async ({ context, page }) => {
  const { f, release } = await setup(context, page, false, true)
  const list = page.locator('.ndjc-admin-appointments-list-items')
  try {
    await expect.poll(() => f.requests.filter(r => r.method === 'GET' && r.path === '/rest/v1/store_employees').length).toBeGreaterThan(0)
    await expect(list.locator('.ndjc-pill-badge--positive')).toHaveText('Alex')
    await expect(list.getByText('Assigned employee', { exact: true })).toHaveCount(0)
  } finally { release() }
})

test('预约姓名与预约条同时显示，不等待设置、筛选或定金摘要', async ({ context, page }) => {
  const releases: (() => void)[] = []
  let initialRequests = 0
  const { f, release } = await setup(context, page, false, true, fixture => {
    initialRequests = fixture.requests.length
    releases.push(
      fixture.holdNext('GET', '/rest/v1/appointment_settings'),
      fixture.holdNext('POST', '/rest/v1/rpc/ndjc_appointment_filter_options'),
      fixture.holdNext('POST', '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')
    )
  })
  try {
    const list = page.locator('.ndjc-admin-appointments-list-items')
    await expect(list.getByText('Test Haircut', { exact: true })).toBeVisible()
    await expect(list.locator('.ndjc-pill-badge--positive')).toHaveText('Alex')
    await expect.poll(() => f.requests.slice(initialRequests).filter(r =>
      ['/rest/v1/appointment_settings', '/rest/v1/rpc/ndjc_appointment_filter_options',
        '/rest/v1/rpc/ndjc_booking_deposit_summary_v3'].includes(r.path)).length).toBeGreaterThanOrEqual(3)
    await expect(list.getByText('Assigned employee', { exact: true })).toHaveCount(0)
  } finally {
    releases.forEach(unblock => unblock())
    release()
  }
})
