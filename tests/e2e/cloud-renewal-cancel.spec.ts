import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function open(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
}
function actions(requests: Array<{ path: string; body: unknown }>, action: string) {
  return requests.filter(r => r.path === '/api/merchant-cloud-renewal' && (r.body as { action?: string })?.action === action)
}

test('创建后冻结套餐，取消后恢复并可选择新套餐', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await open(page)
  const cancel = page.getByRole('button', { name: 'Cancel order' })
  await expect(cancel).toBeDisabled()
  const hint = page.getByText('To change your plan, cancel this order first.')
  await expect(hint).toHaveCount(0)
  await page.getByRole('radio', { name: /30 days/ }).check()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await expect(cancel).toBeEnabled()
  await expect(hint).toBeVisible()
  await expect(page.getByRole('radio', { name: /90 days/ })).toBeDisabled()
  const primaryBox = await page.getByRole('button', { name: 'Resume PayPal' }).boundingBox()
  const secondaryBox = await cancel.boundingBox()
  expect(secondaryBox?.width).toBe(primaryBox?.width)
  expect(primaryBox?.height).toBe(40)
  expect(secondaryBox?.height).toBe(primaryBox?.height)
  expect(secondaryBox!.y - (primaryBox!.y + primaryBox!.height)).toBeGreaterThanOrEqual(16)
  await cancel.click()
  await expect(page.getByText('Checkout canceled.')).toBeVisible()
  await expect(hint).toHaveCount(0)
  await expect(cancel).toBeDisabled()
  await page.getByRole('radio', { name: /90 days/ }).check()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  expect(actions(f.requests, 'checkout')).toHaveLength(2)
  expect(actions(f.requests, 'cancel')).toHaveLength(1)
  expect((actions(f.requests, 'checkout')[1].body as { renewId: string }).renewId).toBe('90d')
})

test('取消失败保留原订单，不允许重新创建', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_cancel_error = [{ fail: true }]
  await open(page)
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await page.getByRole('button', { name: 'Cancel order' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Payment changed' })).toBeVisible()
  await expect(page.getByRole('radio', { name: /30 days/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  expect(actions(f.requests, 'checkout')).toHaveLength(1)
})

test('从服务器恢复原订单和套餐，处理中禁止取消', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_renewal_view = [{ blockingOrder: { orderId: 'server-order', checkoutState: 'checkout_created', renewId: '90d' } }]
  f.data.fixture_renewal_status = [{ status: 'checkout_created', checkoutState: 'checkout_created', renewId: '90d',
    approvalUrl: 'https://www.sandbox.paypal.com/checkout/server-order' }]
  await open(page)
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await expect(page.getByRole('radio', { name: /90 days/ })).toBeChecked()
  f.data.fixture_renewal_status = [{ status: 'processing', checkoutState: 'processing' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: 'Processing payment…' })).toBeDisabled()
  await expect(page.getByText('Payment is processing. Please wait.')).toBeVisible()
  await expect(page.getByText('To change your plan, cancel this order first.')).toHaveCount(0)
  const primary = page.getByRole('button', { name: 'Processing payment…' })
  const secondary = page.getByRole('button', { name: 'Cancel order' })
  await expect(secondary).toBeDisabled()
  const disabledAppearance = (button: typeof primary) => button.evaluate(el => {
    const style = getComputedStyle(el)
    return { background: style.backgroundColor, image: style.backgroundImage, color: style.color,
      shadow: style.boxShadow, opacity: style.opacity, filter: style.filter }
  })
  const primaryStyle = await disabledAppearance(primary)
  expect(primaryStyle).toMatchObject({ image: 'none', shadow: 'none', opacity: '1', filter: 'none' })
  expect(await disabledAppearance(secondary)).toEqual(primaryStyle)
  expect(actions(f.requests, 'checkout')).toHaveLength(0)
})
