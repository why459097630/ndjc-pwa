import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('顾客取消订金预约后显示退款进度并刷新结果 @MYBOOK-05 @MYBOOK-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'deposit-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Deposit guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'confirmed',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'deposit-booking', state: 'paid', amount_minor: 1000,
    refunded_minor: 0, currency: 'usd', cancel_notice_hours: 24 }]
  const open = async () => {
    await page.goto('/pwa/' + fixtureStore)
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
  }
  await open()
  await expect(page.getByText(/10.00 USD · Paid/)).toBeVisible()
  await page.getByRole('checkbox', { name: 'Cancel this booking' }).click()
  await page.getByRole('button', { name: 'Submit change' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect.poll(() => f.data.fixture_deposits[0].state).toBe('refund_pending')
  await open()
  await expect(page.getByText(/Refund pending/)).toBeVisible()
  Object.assign(f.data.fixture_deposits[0], { state: 'refunded', refunded_minor: 1000 })
  await open()
  await expect(page.getByText(/10.00 USD · Refunded/)).toBeVisible()
})
