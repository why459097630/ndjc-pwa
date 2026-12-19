import { test, expect } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-PAY-03 未就绪账户不能启用订金并提示连接', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: false, chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByText(/Connect a verified Stripe account/)).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Require deposits' }).or(page.getByRole('button', { name: 'Require deposits' }))).toBeDisabled()
  expect(f.requests.filter(r => (r.body as { action?: string })?.action === 'save_settings')).toHaveLength(0)
})

test('G-PAY-01 G-PAY-02 G-X59 保存订金设置保留旧订单快照', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposits = [{ booking_id: 'old-booking', state: 'paid', amount_minor: 1000, currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByText('Require deposits', { exact: true }).click()
  await page.getByLabel('Full refund notice (hours)').fill('48')
  await page.getByLabel('Test Haircut deposit').fill('15.00')
  await page.getByRole('button', { name: 'Save deposit settings' }).click()
  await expect(page.getByText('Deposit settings saved.')).toBeVisible()
  expect(f.data.fixture_deposit_settings[0]).toMatchObject({ enabled: true, currency: 'usd', cancel_notice_hours: 48 })
  expect(f.data.fixture_deposit_services[0]).toMatchObject({ dish_id: 'dish-hair', amount_minor: 1500 })
  expect(f.data.fixture_deposits[0]).toMatchObject({ amount_minor: 1000, cancel_notice_hours: 24 })
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Test Haircut deposit')).toHaveValue('15.00')
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
})

test('G-X57 G-X58 Stripe 连接与管理跳转返回后重新读取状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: false, chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await page.route('https://connect.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe test page</p>' }))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Not connected')).toBeVisible()
  await page.getByPlaceholder('US').fill('US')
  await page.getByRole('button', { name: 'Connect Stripe' }).click()
  await expect(page.getByText('Stripe test page')).toBeVisible()
  f.data.fixture_payment_status = [{ connected: true, chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  await page.goBack()
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Ready to receive payments')).toBeVisible()
  await page.getByRole('button', { name: 'Manage account and payments in Stripe' }).click()
  await expect(page.getByText('Stripe test page')).toBeVisible()
  await page.goBack()
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Ready to receive payments')).toBeVisible()
  expect(f.requests.filter(r => r.path === '/functions/v1/booking_payments' && ['connect', 'manage'].includes((r.body as { action: string }).action))).toHaveLength(2)
})

test('G-CLOUD-04 G-X62 恢复未完成续费后读取确认到期时间', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await page.getByRole('button', { name: 'Continue with PayPal' }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeVisible()
  await page.getByRole('button', { name: 'Check payment' }).click()
  await expect(page.getByText(/Payment has not been confirmed/)).toBeVisible()
  f.data.fixture_renewal_status = [{ status: 'processed' }]
  await page.getByRole('button', { name: 'Check payment' }).click()
  await expect(page.getByText('Cloud renewal completed.')).toBeVisible()
  await expect(page.getByText(/Current expiry/)).toContainText('2099')
  expect(f.requests.filter(r => r.path === '/api/merchant-cloud-renewal' && (r.body as { action?: string })?.action === 'checkout')).toHaveLength(1)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cloud status and renewal' })).toContainText('2099')
})
