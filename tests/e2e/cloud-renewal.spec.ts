import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('续费期限切换更新预计到期时间 @CLOUD-01 @CLOUD-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText(fixtureStore, { exact: true })).toBeVisible()
  const radios = page.getByRole('radio')
  await expect(radios).toHaveCount(3)
  await expect(page.getByText('Customer hub', { exact: true })).toBeVisible()
  await expect(page.getByText('What cloud service does', { exact: true })).toBeVisible()
  await expect(page.getByText('Best value', { exact: true })).toHaveCount(1)
  await expect(page.getByText(/\/ day/)).toHaveCount(3)
  const checkout = page.getByRole('button', { name: /^Continue with PayPal ·/ })
  await expect(checkout).toBeEnabled()
  await expect(checkout).toHaveClass(/ndjc-control-pill-button.*is-selected/)
  await expect(checkout).toHaveCSS('background-image', /linear-gradient/)
  await checkout.dispatchEvent('pointerdown')
  await expect(checkout).toHaveCSS('filter', 'brightness(0.94)')
  await checkout.dispatchEvent('pointercancel')
  await expect(checkout).toHaveCSS('filter', 'none')
  await expect(page.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', 'https://ndjc-test.invalid/terms')
  await expect(page.getByRole('link', { name: 'Refund Policy' })).toHaveAttribute('href', 'https://ndjc-test.invalid/refund')
  const expiry = page.getByText('Estimated new expiry', { exact: true }).locator('..')
  const before = await expiry.textContent() ?? ''
  await radios.nth(1).check()
  await expect(radios.nth(1)).toBeChecked()
  await expect(expiry).not.toHaveText(before)
  expect(f.requests.filter(r => r.path === '/api/merchant-cloud-renewal' &&
    (r.body as { action?: string })?.action === 'checkout')).toHaveLength(0)
})

test('未付款继续原订单，服务端关闭后释放套餐 @CLOUD-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_end_at: '2031-06-01T00:00:00Z', delete_at: '2031-06-15T00:00:00Z' })
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  page.on('dialog', (dialog) => void dialog.accept())
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('radio').first()).toBeVisible()
  const before = await page.getByText('Current expiry', { exact: true }).first().locator('..').textContent() ?? ''
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByText(/Complete payment in PayPal/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await expect(page.getByRole('radio').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Resume PayPal' }).click()
  f.data.fixture_renewal_status = [{ status: 'checkout_unavailable', checkoutState: 'closed_unpaid' }]
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await expect(page.getByText('Current expiry', { exact: true }).first().locator('..')).toHaveText(before)
  expect(f.requests.filter((r) => r.path === '/api/merchant-cloud-renewal' &&
    (r.body as { action?: string })?.action === 'checkout')).toHaveLength(1)
})

test('已付款但未续期时保留订单，不能清除后重复付款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_status = [{ status: 'manual_review_required', checkoutState: 'renewal_failed' }]
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  page.on('dialog', dialog => void dialog.accept())
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('status').filter({ hasText: /Renewal failed/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear saved checkout' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toHaveCount(0)
})

test('已退款订单清除本地等待状态并提示退款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_status = [{ status: 'refunded' }]
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText(/Payment was refunded/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
})

test('旧未付款关闭记录自动释放套餐选项，不再提示已收款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_status = [{ status: 'manual_review_required', checkoutState: 'closed_unpaid' }]
  await page.addInitScript(({ store }) => {
    localStorage.setItem('ndjc:cloud-renewal:' + store, JSON.stringify({ orderId: 'old-order', url: 'https://www.sandbox.paypal.com/checkout/old' }))
  }, { store: fixtureStore })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await expect(page.getByText(/Payment was received/)).toHaveCount(0)
  await page.getByRole('radio', { name: /30 days/ }).check()
  await expect(page.getByRole('radio', { name: /30 days/ })).toBeChecked()
})

test('没有本地 checkout 也能显示服务器已付款续期失败并禁止重复付款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_view = [{ renewalFailed: true, lastRenewal: null,
    blockingOrder: { orderId: 'failed-order', checkoutState: 'renewal_failed' } }]
  f.data.fixture_renewal_status = [{ status: 'manual_review_required', checkoutState: 'renewal_failed' }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Renewal failed/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Renewal failed' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toHaveCount(0)
})
