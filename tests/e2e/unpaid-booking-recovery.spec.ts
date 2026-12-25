import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('退出付款后可继续原会话，取消释放占位且商家看不到未付款预约', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
  const base = '/pwa/' + fixtureStore
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
  await page.clock.setFixedTime(today)
  await page.route('https://checkout.stripe.com/**', route => {
    const id = new URL(route.request().url()).pathname.split('/').pop()
    return route.fulfill({ contentType: 'text/html', body:
      '<p>Stripe checkout</p><a href="http://127.0.0.1:3100' + base +
      '?ndjc_checkout=cancel&booking_id=' + id + '">Return to bookings</a>' })
  })
  await page.goto(base)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Recovery guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText('Stripe checkout')).toBeVisible()
  const id = String(f.data.fixture_deposits[0].booking_id)
  await page.getByRole('link', { name: 'Return to bookings' }).click()
  await expect(page.getByText('Awaiting payment', { exact: true }).first()).toBeVisible()
  const listCountdown = page.locator('.ndjc-bookings-list-items').getByText(/^\d{2,}:\d{2}$/)
  await expect(listCountdown).toHaveCSS('font-size', '13px')
  await expect(listCountdown).toHaveCSS('font-variant-numeric', 'tabular-nums')
  await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText(/Complete payment within/)).toBeVisible()
  const detailCountdown = page.getByText(/Complete payment within/).locator('span')
  await expect(detailCountdown).toHaveCSS('font-size', '18px')
  await expect(detailCountdown).toHaveCSS('font-variant-numeric', 'tabular-nums')
  const mc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(mc, { sharedData: f.data })
  const merchant = await mc.newPage()
  try {
    await merchant.clock.setFixedTime(today)
    await merchant.goto('http://127.0.0.1:3100' + base)
    await signIn(merchant)
    await merchant.getByRole('button', { name: /^Appointments/ }).click()
    await merchant.getByRole('button', { name: 'List', exact: true }).click()
    await expect(merchant.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(0)
  } finally { await mc.close() }
  await page.getByRole('button', { name: 'Continue payment' }).click()
  await expect(page.getByText('Stripe checkout')).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/test/' + id)
  expect(f.data.fixture_deposits).toHaveLength(1)
  expect(f.requests.filter(r => r.path === '/functions/v1/booking_payments' &&
    (r.body as { action?: string })?.action === 'resume_checkout')).toHaveLength(1)
  await page.getByRole('link', { name: 'Return to bookings' }).click()
  await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Cancel payment reservation' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect.poll(() => f.data.fixture_deposits[0].state).toBe('expired')
  await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('倒计时结束后刷新并移除已过期占位', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const now = new Date()
  const date = new Date(now.getTime() + 86400000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({
    id: 'expired-hold', store_id: fixtureStore, client_id: '00000000-0000-4000-8000-000000000001',
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Guest',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_time_zone: 'UTC', status: 'pending', created_at: now.toISOString(), updated_at: now.toISOString()
  })
  f.data.fixture_deposits = [{ booking_id: 'expired-hold', state: 'awaiting', submitted_at: null,
    amount_minor: 1500, currency: 'usd', cancel_notice_hours: 24, expires_at: new Date(now.getTime() + 60000).toISOString() }]
  await page.clock.install({ time: now })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  await expect(page.getByText('Awaiting payment', { exact: true })).toBeVisible()
  await page.clock.fastForward(2000)
  await expect(page.locator('.ndjc-bookings-list-items').getByText(/^\d{2,}:\d{2}$/)).toHaveCSS('color', 'rgb(180, 35, 42)')
  f.data.fixture_deposits[0].state = 'expired'
  await page.clock.fastForward(61000)
  await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(0)
})
