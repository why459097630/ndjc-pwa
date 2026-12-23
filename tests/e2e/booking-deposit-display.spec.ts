import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('商品详情和预约页复用同一份定金报价', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  f.failAlways('POST', '/rest/v1/rpc/ndjc_booking_deposit_quote')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText('Booking deposit · 10.00 USD')).toBeVisible()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_booking_deposit_quote')).toHaveLength(0)
})
