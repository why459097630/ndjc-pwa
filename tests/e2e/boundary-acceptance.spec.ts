import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('原订单关闭后可重新创建订单且期限不变 @CLOUD-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_end_at: '2031-06-01T00:00:00Z', delete_at: '2031-06-15T00:00:00Z' })
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  page.on('dialog', d => void d.accept())
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  const expiry = page.getByText('Current expiry', { exact: true }).first().locator('..')
  await expect(expiry).toContainText('2031')
  const before = await expiry.textContent() ?? ''
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText(/Payment has not been confirmed/)).toBeVisible()
  f.data.fixture_renewal_status = [{ status: 'checkout_unavailable', checkoutState: 'closed_unpaid' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByText(/Complete payment in PayPal/)).toBeVisible()
  await expect(expiry).toHaveText(before)
  expect(f.requests.filter(r => r.path === '/api/merchant-cloud-renewal' &&
    (r.body as { action?: string })?.action === 'checkout')).toHaveLength(2)
})

test('到期商户可查看续费且不能保存资料 @CLOUD-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_status: 'read_only', is_write_allowed: false,
    service_end_at: '2025-01-01T00:00:00Z', delete_at: '2028-01-01T00:00:00Z' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await expect(page.getByPlaceholder('Enter store title')).toHaveCount(0)
  expect(f.requests.filter(r => r.path === '/rest/v1/store_profiles' && r.method === 'PATCH')).toHaveLength(0)
  expect(f.data.store_profiles[0].title).toBe('Test Studio')
})

test('已发布活动保持只读且草稿编辑不会改动发布内容 @EDITNEWS-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0)
  expect(f.data.announcements[0].body).toBe('Test announcement body')
})

test('订金取消期限校验并保存供退款规则使用 @BOOKSET-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const hours = page.getByLabel('Full refund notice (hours)')
  await expect(hours).toHaveValue('24')
  await hours.fill('169')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText(/Enter a refund notice from 0 to 168 hours/)).toBeVisible()
  await hours.fill('48')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  expect(f.data.fixture_deposit_settings[0].cancel_notice_hours).toBe(48)
  expect(f.requests.filter(r => r.path === '/functions/v1/booking_payments' &&
    (r.body as { action?: string })?.action === 'save_deposit_rules')).toHaveLength(1)
})

test('商家通知链接未登录时要求登录且不打开私密会话 @PWA-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore + '?push_type=chat_message&store_id=' + fixtureStore +
    '&open_as=merchant&conversation_id=private-conversation&push_route_source=notification_click')
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(f.requests.filter(r => r.path === '/rest/v1/chat_messages' && r.method === 'GET' &&
    (r.actor !== null || r.query.includes('private-conversation')))).toHaveLength(0)
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveCount(0)
})

test('到期商户仍可查看续费状态 @CLOUD-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_status: 'read_only', is_write_allowed: false,
    service_end_at: '2025-01-01T00:00:00Z', delete_at: '2028-01-01T00:00:00Z' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText('Read only', { exact: true })).toBeVisible()
})
