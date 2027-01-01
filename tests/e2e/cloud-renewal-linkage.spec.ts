import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const endpoint = '/api/merchant-cloud-renewal'
const countAction = (requests: Array<{ path: string; body: unknown }>, action: string) =>
  requests.filter(r => r.path === endpoint && (r.body as { action?: string })?.action === action).length

test('付款返回后自动查询，续期到账同步显示到 Admin', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_status: 'active', service_end_at: '2031-06-01T00:00:00Z', delete_at: '2031-06-15T00:00:00Z' })
  await page.addInitScript(() => {
    window.open = () => ({
      opener: null,
      location: { set href(value: string) { localStorage.setItem('test-paypal-opened', value) } },
      close() {}
    }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText('Current expiry', { exact: true }).locator('..')).toContainText('2031')
  await page.getByRole('radio', { name: /90 days/ }).check()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('test-paypal-opened'))).toContain('sandbox.paypal.com')
  f.data.fixture_renewal_status = [{ status: 'processing', checkoutState: 'processing' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: 'Processing payment…' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: /30 days/ })).toBeDisabled()
  f.data.fixture_renewal_status = [{ status: 'processed', checkoutState: 'processed' }]
  await expect(page.getByText('Cloud renewal completed.')).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Current expiry', { exact: true }).locator('..')).toContainText('2099')
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  expect(countAction(f.requests, 'checkout')).toBe(1)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cloud status and renewal' }).getByText('Current expiry', { exact: true }).locator('..')).toContainText('2099')
})

test('后台刷新保留已验证按钮，点击付款仍等待最新报价', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  const button = page.getByRole('button', { name: /^Continue with PayPal/ })
  await expect(button).toBeEnabled()
  const release = f.holdNext('POST', endpoint)
  try {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect.poll(() => countAction(f.requests, 'quote')).toBeGreaterThanOrEqual(2)
    await expect(button).toBeEnabled()
    await button.click()
    await expect.poll(() => countAction(f.requests, 'quote')).toBeGreaterThanOrEqual(3)
    await expect.poll(() => countAction(f.requests, 'checkout')).toBe(1)
  } finally { release() }
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  expect(countAction(f.requests, 'checkout')).toBe(1)
})

test('无原付款链接的服务器订单只能重查，不能重复创建', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_view = [{ blockingOrder: { orderId: 'server-order', checkoutState: 'checkout_created' } }]
  f.data.fixture_renewal_status = [{ status: 'checkout_created', checkoutState: 'checkout_created' }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: 'Retry status' })).toBeEnabled()
  await expect(page.getByRole('radio').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Retry status' }).click()
  await expect.poll(() => countAction(f.requests, 'status')).toBeGreaterThanOrEqual(2)
  expect(countAction(f.requests, 'checkout')).toBe(0)
  f.data.fixture_renewal_view = []
  f.data.fixture_renewal_status = [{ status: 'checkout_unavailable', checkoutState: 'closed_unpaid' }]
  await page.getByRole('button', { name: 'Retry status' }).click()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await expect(page.getByRole('radio').first()).toBeEnabled()
})

test('处理中重查达到上限后可手动重试，不生成新订单', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_status = [{ status: 'processing', checkoutState: 'processing' }]
  await page.clock.install()
  await page.addInitScript(({ store }) => {
    localStorage.setItem('ndjc:cloud-renewal:' + store, JSON.stringify({
      orderId: 'pending-order', url: 'https://www.sandbox.paypal.com/checkout/test'
    }))
  }, { store: fixtureStore })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: 'Processing payment…' })).toBeDisabled()
  const initial = countAction(f.requests, 'status')
  for (const [index, delay] of [3000, 6000, 12000, 24000, 30000].entries()) {
    const response = page.waitForResponse(r => r.url().includes(endpoint) &&
      r.request().postDataJSON()?.action === 'status')
    await page.clock.fastForward(delay + 500)
    await response
    await expect.poll(() => countAction(f.requests, 'status')).toBe(initial + index + 1)
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  await expect(page.getByRole('button', { name: 'Retry status' })).toBeEnabled()
  expect(countAction(f.requests, 'checkout')).toBe(0)
  f.data.fixture_renewal_status = [{ status: 'processed', checkoutState: 'processed' }]
  await page.getByRole('button', { name: 'Retry status' }).click()
  await expect(page.getByText('Cloud renewal completed.')).toBeVisible()
  await expect(page.getByText('Current expiry', { exact: true }).locator('..')).toContainText('2099')
  expect(countAction(f.requests, 'checkout')).toBe(0)
})
