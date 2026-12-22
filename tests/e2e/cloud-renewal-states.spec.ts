import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openRenewal(page: import('@playwright/test').Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
}

test('未到期显示起算日期，切换周期更新预计到期', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const end = new Date(Date.now() + 10 * 86400000).toISOString()
  Object.assign(f.data.stores[0], { service_status: 'active', service_end_at: end, delete_at: new Date(Date.now() + 24 * 86400000).toISOString() })
  await openRenewal(page)
  await expect(page.getByText('Renewal start', { exact: true }).locator('..')).not.toContainText('Upon payment')
  const expiry = page.getByText('Estimated new expiry', { exact: true }).locator('..')
  const before = await expiry.textContent()
  await page.getByRole('radio', { name: /30 days/ }).check()
  await expect(expiry).not.toHaveText(before || '')
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
})

test('已到期但可续费显示付款确认起算', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openRenewal(page)
  Object.assign(f.data.stores[0], { service_status: 'read_only', service_end_at: new Date(Date.now() - 86400000).toISOString(), delete_at: new Date(Date.now() + 86400000).toISOString() })
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText('Upon payment confirmation', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
})

for (const mode of ['deleted', 'deadline'] as const) {
  test(mode + ' 隐藏续费入口', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    Object.assign(f.data.stores[0], {
      service_status: mode === 'deleted' ? 'deleted' : 'read_only',
      service_end_at: new Date(Date.now() - 20 * 86400000).toISOString(),
      delete_at: new Date(Date.now() - 86400000).toISOString()
    })
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect(page.getByText('This cloud store can no longer be renewed.')).toBeVisible()
    await expect(page.getByRole('radio')).toHaveCount(0)
    await expect(page.getByText('Estimated new expiry', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toHaveCount(0)
  })
}

test('付款前状态变为已删除时不创建订单', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => { window.open = () => ({ opener: null, close() {}, location: { href: '' } }) as unknown as Window })
  await openRenewal(page)
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  Object.assign(f.data.stores[0], { service_status: 'deleted' })
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByText('This cloud store can no longer be renewed.').first()).toBeVisible()
  expect(f.requests.filter(r => r.path === '/api/merchant-cloud-renewal' &&
    (r.body as { action?: string })?.action === 'checkout')).toHaveLength(0)
})
