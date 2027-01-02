import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('定金付款前预约不可见，取消和超时后可重新预约，付款后商家才能查看', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
  await page.clock.setFixedTime(today)
  await page.route('https://www.sandbox.paypal.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>PayPal checkout</p>' }))
  const base = '/pwa/' + fixtureStore
  async function book(p: Page) {
    if (new URL(p.url()).pathname === base) {
      await p.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
    } else {
      await p.goto(base, { waitUntil: 'domcontentloaded' })
    }
    await p.getByText('Test Haircut', { exact: true }).click()
    await p.getByRole('button', { name: 'Book appointment' }).click()
    await p.getByRole('button', { name: /Today/ }).first().click()
    await p.getByPlaceholder('Enter your name').fill('Deposit guest')
    await p.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
    await p.getByRole('button', { name: '10:00', exact: true }).click()
    await p.getByRole('button', { name: 'Submit request' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
    await expect(p.getByText('PayPal checkout')).toBeVisible()
    return String(f.data.fixture_deposits[f.data.fixture_deposits.length - 1].booking_id)
  }
  const merchantContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(merchantContext, { sharedData: f.data })
  const merchant = await merchantContext.newPage()
  try {
    await merchant.clock.setFixedTime(today)
    await merchant.goto('http://127.0.0.1:3100' + base)
    await signIn(merchant)
    await merchant.getByRole('button', { name: /^Appointments/ }).click()
    await merchant.getByRole('tab', { name: 'List', exact: true }).click()
    const list = merchant.locator('.ndjc-admin-appointments-list-items')
    const first = await book(page)
    await merchant.reload()
    await signIn(merchant)
    await merchant.getByRole('button', { name: /^Appointments/ }).click()
    await merchant.getByRole('tab', { name: 'List', exact: true }).click()
    await expect(list.getByText('Test Haircut', { exact: true })).toHaveCount(0)
    await page.goto(base + '?ndjc_checkout=cancel&booking_id=' + first)
    await expect.poll(() => new URL(page.url()).searchParams.has('ndjc_checkout')).toBe(false)
    await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
    await expect(page.getByRole('button', { name: 'Continue payment' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel payment reservation' }).click()
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect.poll(() => f.data.fixture_deposits[0].state).toBe('expired')
    await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(0)
    const second = await book(page)
    // Simulate closing Checkout and the server's expiration job.
    f.data.fixture_deposits[1].state = 'expired'
    const hold = f.data.appointment_requests.find(r => r.id === second)!
    hold.status = 'cancelled'
    hold.cancelled_by = 'system'
    const third = await book(page)
    f.data.fixture_deposits[2].state = 'paid'
    await page.goto(base + '?ndjc_checkout=success&booking_id=' + third)
    await expect.poll(() => new URL(page.url()).searchParams.has('ndjc_checkout')).toBe(false)
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(1)
    await merchant.reload()
    await signIn(merchant)
    await merchant.getByRole('button', { name: /^Appointments/ }).click()
    await merchant.getByRole('tab', { name: 'List', exact: true }).click()
    await expect(list.getByText('Test Haircut', { exact: true })).toHaveCount(1)
  } finally { await merchantContext.close() }
})
