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
  await page.goto('/pwa/' + fixtureStore)
  const detailQuote = page.waitForResponse(r => r.url().includes('/functions/v1/booking_payments') && r.request().postDataJSON()?.action === 'quote')
  await page.getByText('Test Haircut', { exact: true }).click()
  await detailQuote
  await expect(page.getByText('Booking deposit · 10.00 USD')).toBeVisible()
  const releaseQuote = f.holdNext('POST', '/functions/v1/booking_payments')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
  await expect.poll(() => f.requests.filter(r => r.path === '/functions/v1/booking_payments' && (r.body as { action?: string })?.action === 'quote').length).toBeGreaterThanOrEqual(2)
  f.data.fixture_deposit_settings[0].default_value = 1500
  releaseQuote()
  await expect(page.getByText(/Deposit · 15.00 USD · Payment required/)).toBeVisible()
})

test('确认期间退款规则变化时重新确认后才跳转付款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.route('https://checkout.stripe.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>Stripe checkout</p>' }))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Deposit guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByText(/Full refund if canceled at least 24 hours/)).toBeVisible()
  f.data.fixture_deposit_settings[0].cancel_notice_hours = 48
  await confirm.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText(/deposit or refund policy changed/i)).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(0)
  await expect(page.getByText(/Full refund if canceled at least 48 hours/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(confirm.getByText(/Full refund if canceled at least 48 hours/)).toBeVisible()
  await confirm.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText('Stripe checkout')).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(1)
  expect(f.data.fixture_deposits[0]).toMatchObject({ cancel_notice_hours: 48, amount_minor: 1000 })
})
