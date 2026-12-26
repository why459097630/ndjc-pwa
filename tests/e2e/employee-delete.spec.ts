import { openSelectOptions } from './select-field-helper'
import { selectDate } from './date-picker-helper'
import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('员工删除确认、取消和重新进入后列表保持一致', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.store_employees.push(
    { id: 'employee-1', store_id: fixtureStore, name: 'Rose', active: true },
    { id: 'employee-2', store_id: fixtureStore, name: 'Jack', active: false }
  )
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  const remove = page.getByRole('button', { name: 'Delete Rose', exact: true })
  await remove.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Delete employee?' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('This employee has no linked appointments.')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(fixture.data.store_employees[0].is_archived).toBe(false)
  await remove.click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(remove).toHaveCount(0)
  await expect(page.getByText('1 employee', { exact: true })).toBeVisible()
  expect(fixture.data.store_employees).toHaveLength(1)
  expect(fixture.data.store_employees[0].id).toBe('employee-2')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Employees/ }).click()
  await expect(page.getByRole('button', { name: 'Delete Rose', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Delete Jack', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Jack.*Inactive/ }).click()
  await expect(page.getByRole('textbox', { name: 'Name *', exact: true })).toHaveValue('Jack')
})

test('员工删除失败保留卡片并可重试', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.store_employees.push({ id: 'employee-1', store_id: fixtureStore, name: 'Rose', active: true })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Delete Rose', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete employee?' })
  fixture.failNext('POST', '/rest/v1/rpc/ndjc_remove_employee')
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toContainText('Unable to delete employee.')
  expect(fixture.data.store_employees[0].is_archived).toBe(false)
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('No employees yet', { exact: true })).toBeVisible()
})

test('员工版本冲突时不删除其他设备的修改', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.store_employees.push({ id: 'employee-1', store_id: fixtureStore, name: 'Rose', active: true })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Delete Rose', exact: true }).click()
  fixture.data.store_employees[0].updated_at = '2026-12-22T00:00:00.000Z'
  const dialog = page.getByRole('dialog', { name: 'Delete employee?' })
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toContainText('Employee changed on another device.')
  expect(fixture.data.store_employees[0].is_archived).toBe(false)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Delete Rose', exact: true })).toBeVisible()
})

test('归档员工保留预约姓名且不能再次分配', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  fixture.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  fixture.data.store_employees.push(
    { id: 'archived-worker', store_id: fixtureStore, name: 'Archived worker', active: false, is_archived: true },
    { id: 'active-worker', store_id: fixtureStore, name: 'Active worker', active: true }
  )
  fixture.data.appointment_requests.push({
    id: 'historical-booking', store_id: fixtureStore, client_id: defaultGuestId, employee_id: 'archived-worker',
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'History guest',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'confirmed',
    updated_at: new Date().toISOString(), created_at: new Date().toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await selectDate(page, page.getByLabel('Go to date'), date)
  const filterOptions = await openSelectOptions(page.getByLabel('Filter by staff'))
  await expect(filterOptions.getByRole('option', { name: 'Archived worker (archived)' })).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /History guest/ }).click()
  const assignment = page.getByLabel('Assign employee')
  const assignmentOptions = await openSelectOptions(assignment)
  await expect(assignmentOptions.getByRole('option', { name: 'Active worker' })).toHaveCount(1)
  await expect(assignmentOptions.getByRole('option', { name: 'Archived worker' })).toHaveCount(0)
  await expect(page.getByText('Archived worker', { exact: true }).last()).toBeVisible()
})

test('只读商家不能删除员工', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const store = fixture.data.stores.find(row => row.store_id === fixtureStore)!
  store.is_write_allowed = false
  store.service_status = 'read_only'
  fixture.data.store_employees.push({ id: 'employee-1', store_id: fixtureStore, name: 'Rose', active: true })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await expect(page.getByText('Rose', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Rose', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add employee' })).toBeDisabled()
})

test('有未来预约禁止删除，只有历史预约时归档并保留姓名', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.store_employees.push(
    { id: 'employee-future', store_id: fixtureStore, name: 'Future worker', active: true },
    { id: 'employee-past', store_id: fixtureStore, name: 'Past worker', active: true }
  )
  for (const [id, employee, offset] of [['future', 'employee-future', 2], ['past', 'employee-past', -2]] as const) {
    const date = new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
    f.data.appointment_requests.push({
      id, store_id: fixtureStore, client_id: defaultGuestId, employee_id: employee,
      source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: id,
      preferred_date: date, preferred_time: '10:00', booking_end_local: date + 'T10:30:00',
      booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Delete Future worker', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete employee?' })
  await expect(dialog).toContainText('Please reassign or cancel')
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Delete Past worker', exact: true }).click()
  await expect(dialog).toContainText('Their name will remain on past appointments.')
  await dialog.getByRole('button', { name: 'Archive' }).click()
  await expect(dialog).toHaveCount(0)
  expect(f.data.store_employees.find(e => e.id === 'employee-past')).toMatchObject({ active: false, is_archived: true, name: 'Past worker' })
  expect(f.data.appointment_requests.find(b => b.id === 'past')?.employee_id).toBe('employee-past')
})

test('确认删除前新增预约时后台重新检查并阻止删除', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.store_employees.push({ id: 'employee-race', store_id: fixtureStore, name: 'Race worker', active: true })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Delete Race worker', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete employee?' })
  await expect(dialog).toContainText('no linked appointments')
  f.data.appointment_requests.push({
    id: 'new-booking', store_id: fixtureStore, employee_id: 'employee-race',
    status: 'confirmed', preferred_date: '2099-01-01', booking_end_local: '2099-01-01T10:30:00'
  })
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toContainText('upcoming appointments')
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled()
  expect(f.data.store_employees).toHaveLength(1)
})
