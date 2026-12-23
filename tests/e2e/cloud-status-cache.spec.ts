import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, merchantEmail, merchantPassword, signIn } from './business-fixture'

test.use({ locale: 'zh-CN', timezoneId: 'UTC' })

test('Admin 和续费卡片使用英文日期并保存上次成功状态', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  Object.assign(fixture.data.stores[0], {
    service_end_at: '2027-01-02T13:06:00Z', delete_at: '2027-01-16T13:06:00Z', service_status: 'active'
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const card = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(card).toContainText('Jan 2, 2027, 1:06 PM')
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ndjc:cloud-service-status:v1:')).length)).toBe(1)
  await card.click()
  await expect(page.getByLabel('Cloud status', { exact: true })).toContainText('Jan 16, 2027, 1:06 PM')
})

test('重新登录先显示缓存，刷新失败保留数据且可重试', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  Object.assign(fixture.data.stores[0], { service_end_at: '2031-01-02T13:06:00Z', service_status: 'active' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const card = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(card).toContainText('Jan 2, 2031, 1:06 PM')
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ndjc:cloud-service-status:v1:')).length)).toBe(1)
  await page.getByRole('button', { name: /^Sign out/ }).click()
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let mode: 'hold-fail' | 'success' = 'hold-fail'
  await page.route('**/rest/v1/stores?*', async route => {
    if (route.request().method() !== 'GET') return route.fallback()
    if (mode === 'success') return route.fallback()
    await gate
    return route.fulfill({ status: 503, json: { message: 'Unavailable' } })
  })
  try {
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.getByPlaceholder('Enter email').fill(merchantEmail)
    await page.getByPlaceholder('Enter password').fill(merchantPassword)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
    await expect(card).toContainText('Jan 2, 2031, 1:06 PM')
  } finally { release() }
  await expect(page.getByText('Could not refresh cloud status.')).toBeVisible()
  await expect(card).toContainText('Jan 2, 2031, 1:06 PM')
  fixture.data.stores[0].service_end_at = '2032-01-02T13:06:00Z'
  mode = 'success'
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(card).toContainText('Jan 2, 2032, 1:06 PM')
  await expect(page.getByText('Could not refresh cloud status.')).toHaveCount(0)
})

test('不同商户的缓存不会显示在当前卡片', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.addInitScript(() => {
    localStorage.setItem('ndjc:cloud-service-status:v1:store_000001:another-merchant', JSON.stringify({
      storeId: 'store_000001', planType: 'standard', serviceStatus: 'active',
      serviceEndAt: '1999-01-02T13:06:00Z', deleteAt: null, isWriteAllowed: true
    }))
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Cloud status and renewal' })).not.toContainText('1999')
})

test('云端状态不等待预约列表刷新', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  Object.assign(fixture.data.stores[0], { service_end_at: '2031-01-02T13:06:00Z', service_status: 'active' })
  const release = fixture.holdNext('POST', '/rest/v1/rpc/ndjc_merchant_appointment_list_page')
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await expect.poll(() => fixture.requests.some(r => r.method === 'POST' && r.path === '/rest/v1/rpc/ndjc_merchant_appointment_list_page')).toBeTruthy()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Cloud status and renewal' })).toContainText('Jan 2, 2031, 1:06 PM')
  } finally { release() }
})
