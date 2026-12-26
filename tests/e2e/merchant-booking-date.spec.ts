import { test, expect } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test.use({ timezoneId: 'Asia/Tokyo' })

test('商家跨午夜时列表和日周使用商家日期，保留主动选择的日期', async ({ context, page }) => {
  await page.clock.install({ time: new Date('2026-12-26T04:59:50Z') })
  const f = await installBusinessFixture(context)
  f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York' })
  for (const [date, name] of [['2026-12-24', 'Past'], ['2026-12-25', 'Today'], ['2026-12-26', 'Tomorrow'], ['2026-12-27', 'Selected']]) {
    f.data.appointment_requests.push({
      id: 'date-' + name, store_id: fixtureStore, client_id: defaultGuestId,
      source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: name,
      preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
      booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30,
      booking_time_zone: 'America/New_York', status: 'confirmed',
      created_at: '2026-12-25T12:00:00Z', updated_at: '2026-12-25T12:00:00Z'
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  const list = page.locator('.ndjc-admin-appointments-list-items')
  await expect(list.getByText(/Dec 25, 10:00/)).toBeVisible()
  await expect(list.getByText(/Dec 24, 10:00/)).toHaveCount(0)
  await page.getByRole('tab', { name: 'Day' }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(calendar.getByRole('button', { name: /Today/ })).toBeVisible()
  await page.clock.fastForward(40_000)
  await expect(calendar.getByRole('button', { name: /Tomorrow/ })).toBeVisible()
  await expect(calendar.getByRole('button', { name: /Today/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Dec 27', exact: true }).click()
  await expect(calendar.getByRole('button', { name: /Selected/ })).toBeVisible()
  await page.clock.fastForward(172_800_000)
  await expect(calendar.getByRole('button', { name: /Selected/ })).toBeVisible()
  await page.getByRole('tab', { name: 'Week' }).click()
  await expect(calendar).toBeVisible()
  await page.getByRole('tab', { name: 'List' }).click()
  await expect(list.getByText(/Dec 25, 10:00/)).toHaveCount(0)
})
