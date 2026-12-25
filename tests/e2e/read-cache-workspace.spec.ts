import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('merchant booking details reuse schedule and employee data during refresh', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  f.data.store_employees.push({ id: 'cache-employee', store_id: fixtureStore, name: 'Alex', active: true,
    service_ids: ['dish-hair'], weekly_schedule: [] })
  f.data.appointment_requests.push({ id: 'cache-reschedule', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', employee_id: 'cache-employee', service_title: 'Test Haircut',
    customer_name: 'Guest', customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
  const schedule = page.locator('.ndjc-appointment-reschedule-section')
  await expect(schedule.getByRole('button', { name: '11:00', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  const releaseSlots = f.holdNext('POST', '/rest/v1/rpc/ndjc_reschedule_slots')
  const releaseEmployees = f.holdNext('GET', '/rest/v1/store_employees')
  try {
    await page.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(schedule.getByRole('button', { name: '11:00', exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Assign employee' })).toContainText('Alex')
  } finally { releaseSlots(); releaseEmployees() }
})
