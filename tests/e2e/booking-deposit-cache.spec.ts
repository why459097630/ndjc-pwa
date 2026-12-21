import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, otherStore, otherEmail } from './business-fixture'

const paymentPath = '/functions/v1/booking_payments'

test('重复进入立即显示缓存，慢网刷新不覆盖草稿，保存后更新', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('24')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const release = f.holdNext('POST', paymentPath)
  try {
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('24')
    await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0)
    await page.getByLabel('Full refund notice (hours)').fill('48')
  } finally { release() }
  await expect.poll(() => f.requests.filter(r => r.path === paymentPath &&
    (r.body as { action?: string })?.action === 'deposit_snapshot').length).toBeGreaterThanOrEqual(2)
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  await page.getByRole('button', { name: 'Save deposit settings' }).click()
  await expect(page.getByText('Deposit settings saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  f.failAlways('POST', paymentPath)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  await expect(page.getByText('Unable to sync deposit settings. Please retry.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Require deposits/ })).toBeDisabled()
})

test('Stripe 实时验证期间展示设置但禁止开启押金', async ({ context, page }) => {
  await installBusinessFixture(context)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let refreshing = false
  await context.route('**/functions/v1/booking_payments', async route => {
    const body = route.request().postDataJSON() as { action?: string }
    if (body?.action === 'deposit_status') {
      refreshing = true
      await gate
    }
    await route.fallback()
  })
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await expect.poll(() => refreshing).toBe(true)
    await expect(page.getByLabel('Full refund notice (hours)')).toBeVisible()
    await expect(page.getByRole('button', { name: /Require deposits/ })).toBeDisabled()
  } finally { release() }
  await expect(page.getByRole('button', { name: /Require deposits/ })).toBeEnabled()
})

test('退出商户清除押金缓存，切换商户不显示旧设置', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: false, currency: 'usd', cancel_notice_hours: 48 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage)
    .filter(key => key.startsWith('ndjc:deposit-status:v1:')).length)).toBe(0)
  f.data.fixture_deposit_settings = [{ enabled: false, currency: 'eur', cancel_notice_hours: 12 }]
  await page.goto('/pwa/' + otherStore)
  await signIn(page, otherEmail)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('12')
})
