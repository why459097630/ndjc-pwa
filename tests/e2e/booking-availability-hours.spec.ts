import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue, openSelectOptions } from './select-field-helper'
import { selectTime } from './time-picker-helper'

test('预约时段设置保存后同步日周表，提醒支持全部小时并可关闭', async ({ browser, context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await selectTime(page, page.getByRole('button', { name: 'Start', exact: true }), '10:00')
  await selectTime(page, page.getByRole('button', { name: 'End', exact: true }), '22:00')
  await page.getByRole('button', { name: '90 min', exact: true }).click()
  const reminders = page.getByLabel('Booking reminders')
  const options = await openSelectOptions(reminders)
  await expect(options.getByRole('option')).toHaveCount(25)
  await chooseSelectValue(reminders, '24h')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.reminder_mode).toBe('24h')
  expect(fixture.data.appointment_settings[0]).toMatchObject({
    available_start_time: '10:00', available_end_time: '22:00', slot_interval_minutes: 90
  })
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByRole('combobox', { name: 'Booking reminders' })).toHaveAttribute('data-value', '24h')
  await page.getByRole('button', { name: '120 min', exact: true }).click()
  await chooseSelectValue(reminders, 'off')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.slot_interval_minutes).toBe(120)
  expect(fixture.data.appointment_settings[0].reminder_mode).toBe('off')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Appointments/ }).click()
  for (const mode of ['Day', 'Week']) {
    await page.getByRole('tab', { name: mode, exact: true }).click()
    const grid = page.getByRole('region', { name: 'Scrollable booking calendar' })
    await expect(grid.getByText('21:30', { exact: true })).toBeAttached()
    await expect(grid.getByText('09:00', { exact: true })).toHaveCount(0)
  }
  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(guestContext, { sharedData: fixture.data })
  const guest = await guestContext.newPage()
  try {
    await guest.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await expect(guest.getByRole('button', { name: '10:00', exact: true })).toBeEnabled()
    await expect(guest.getByRole('button', { name: '12:00', exact: true })).toBeEnabled()
    await expect(guest.getByRole('button', { name: '10:30', exact: true })).toHaveCount(0)
  } finally { await guestContext.close() }
})

test('日周表按员工筛选并保留营业时间外的已有预约', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '11:00', end: '17:00' }))
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, employee_booking_enabled: true,
    available_start_time: '10:00', available_end_time: '22:00', store_time_zone: 'UTC', closed_days: []
  })
  fixture.data.store_employees.push(
    { id: 'alex', store_id: fixtureStore, name: 'Alex', active: true, weekly_schedule: shifts, service_ids: ['dish-hair'] },
    { id: 'sam', store_id: fixtureStore, name: 'Sam', active: true, weekly_schedule: shifts, service_ids: ['dish-hair'] }
  )
  for (const [employee, name, time] of [['alex', 'Early customer', '08:00'], ['sam', 'Other customer', '12:00']]) {
    fixture.data.appointment_requests.push({
      id: employee + '-booking', store_id: fixtureStore, client_id: employee + '-client',
      source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: name, employee_id: employee,
      preferred_date: date, preferred_time: time, booking_start_local: date + 'T' + time + ':00',
      booking_end_local: date + 'T' + time.slice(0, 2) + ':30:00', booking_duration_minutes: 30,
      booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await chooseSelectValue(page.getByLabel('Filter by staff'), 'alex')
  for (const mode of ['Day', 'Week']) {
    await page.getByRole('tab', { name: mode, exact: true }).click()
    const grid = page.getByRole('region', { name: 'Scrollable booking calendar' })
    await expect(grid.getByRole('button', { name: /Early customer/ })).toBeVisible()
    await expect(grid.getByRole('button', { name: /Other customer/ })).toHaveCount(0)
    await expect(grid.getByText('08:00', { exact: true })).toBeAttached()
  }
  await chooseSelectValue(page.getByLabel('Filter by staff'), 'sam')
  const grid = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(grid.getByRole('button', { name: /Other customer/ })).toBeVisible()
  await expect(grid.getByRole('button', { name: /Early customer/ })).toHaveCount(0)
})
