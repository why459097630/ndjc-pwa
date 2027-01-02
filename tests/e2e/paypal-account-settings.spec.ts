import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('商家确认授权后进入 PayPal 沙盒，返回后显示连接状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: false, chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await page.route('https://www.sandbox.paypal.com/**', route => route.fulfill({
    contentType: 'text/html', body: '<p>PayPal sandbox setup</p>' }))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Not connected')).toBeVisible()
  await expect(page.getByText(/Stripe/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Connect PayPal' }).click()
  await page.getByRole('button', { name: 'Go back' }).click()
  expect(f.requests.filter(r => (r.body as { action?: string })?.action === 'paypal_account_start')).toHaveLength(0)
  await page.getByRole('button', { name: 'Connect PayPal' }).click()
  await page.getByRole('button', { name: 'Continue to PayPal' }).click()
  await expect(page.getByText('PayPal sandbox setup')).toBeVisible()
  await page.goto('/pwa/' + fixtureStore + '?ndjc_payments=1&ndjc_paypal=1&merchantIdInPayPal=SELLER123456')
  await signIn(page)
  await expect(page.getByText('Connected for sandbox payments')).toBeVisible()
  expect(f.requests.filter(r => (r.body as { action?: string })?.action === 'paypal_account_refresh')).toHaveLength(1)
})

test('未配置沙盒时显示状态并禁止连接', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ configured: false, connected: false }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('PayPal sandbox partner credentials are not configured.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Connect PayPal' })).toHaveCount(0)
})
