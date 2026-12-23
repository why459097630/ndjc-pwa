import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, otherStore, otherEmail } from './business-fixture'

const paymentPath = '/functions/v1/booking_payments'

test('商户初始化预加载定金快照，进入设置立即显示缓存并在后台验证', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 36 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage)
    .filter(key => key.startsWith('ndjc:deposit-status:v1:')).length)).toBe(1)
  expect(f.requests.some(r => r.path === paymentPath &&
    (r.body as { action?: string })?.action === 'deposit_snapshot')).toBe(true)
  const release = f.holdNext('POST', paymentPath)
  try {
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('36')
    await expect(page.getByText('Loading deposit settings…')).toBeHidden()
    await expect.poll(() => f.requests.some(r => r.path === paymentPath &&
      (r.body as { action?: string })?.action === 'deposit_status')).toBe(true)
    await page.getByLabel('Full refund notice (hours)').fill('48')
  } finally { release() }
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
})

test('首次进入时定金区域立即显示，预约设置不等待定金请求', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const release = f.holdNext('POST', paymentPath)
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await expect(page.getByRole('heading', { name: 'Booking settings' })).toBeVisible()
    await expect(page.getByText('Loading deposit settings…')).toBeVisible()
    await expect(page.getByRole('button', { name: /Require deposits/ })).toBeDisabled()
    const booking = page.getByRole('button', { name: 'Appointment booking', exact: true })
    await expect(booking).toBeEnabled()
    await booking.click()
    await booking.click()
  } finally { release() }
  await expect(page.getByText('Loading deposit settings…')).toBeHidden()
  await expect(page.getByRole('button', { name: /Require deposits/ })).toBeEnabled()
})

test('重复进入立即显示缓存，慢网刷新不覆盖草稿，保存后更新', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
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
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  f.failAlways('POST', paymentPath)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  await expect(page.getByText('Unable to sync deposit settings. Please retry.')).toBeVisible()
  const deposits = page.getByRole('button', { name: /Require deposits/ })
  await expect(deposits).toBeEnabled()
  await deposits.click()
  await expect(deposits).toBeDisabled()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeHidden()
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
    await expect(page.getByLabel('Full refund notice (hours)')).toBeHidden()
    await expect(page.getByRole('button', { name: /Require deposits/ })).toBeDisabled()
  } finally { release() }
  await expect(page.getByRole('button', { name: /Require deposits/ })).toBeEnabled()
  await page.getByRole('button', { name: /Require deposits/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeVisible()
  await page.getByRole('button', { name: /Require deposits/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeHidden()
})

test('退出商户清除押金缓存，切换商户不显示旧设置', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 48 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage)
    .filter(key => key.startsWith('ndjc:deposit-status:v1:')).length)).toBe(0)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'eur', cancel_notice_hours: 12 }]
  await page.goto('/pwa/' + otherStore)
  await signIn(page, otherEmail)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('12')
})

test('统一保存先校验押金，校验失败不写预约设置', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeVisible()
  await page.getByLabel('Full refund notice (hours)').fill('169')
  await expect(page.getByRole('button', { name: 'Save settings', exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  await expect(page.getByText(/Enter a refund notice from 0 to 168 hours/)).toBeVisible()
  expect(f.requests.filter(r => r.path === '/rest/v1/appointment_settings' && r.method !== 'GET')).toHaveLength(0)
  expect(f.requests.filter(r => (r.body as { action?: string })?.action === 'save_deposit_rules')).toHaveLength(0)
})

test('统一保存部分失败后保留押金草稿，重试不重复保存预约', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  let failDeposit = true
  await context.route('**/functions/v1/booking_payments', async route => {
    if (route.request().postDataJSON()?.action === 'save_deposit_rules' && failDeposit) {
      failDeposit = false
      await route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json', body: '{"error":"unavailable"}' })
    } else await route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeVisible()
  await page.getByLabel('Full refund notice (hours)').fill('48')
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  await expect(page.getByText(/Unable to save. Check Stripe readiness/)).toBeVisible()
  await expect(page.getByLabel('Full refund notice (hours)')).toHaveValue('48')
  const bookingWrites = () => f.requests.filter(r => r.path === '/rest/v1/appointment_settings' && r.method !== 'GET').length
  const writes = bookingWrites()
  expect(writes).toBe(0)
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  await expect(page.getByText('Settings saved.', { exact: true })).toBeVisible()
  expect(bookingWrites()).toBe(writes)
  expect(f.data.fixture_deposit_settings[0].cancel_notice_hours).toBe(48)
})

test('一次点击同时保存预约与押金设置', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByLabel('Full refund notice (hours)')).toBeVisible()
  await page.getByLabel('Full refund notice (hours)').fill('36')
  await page.getByRole('button', { name: 'Appointment booking', exact: true }).click()
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  await expect(page.getByText('Settings saved.', { exact: true })).toBeVisible()
  expect(f.data.appointment_settings[0].enabled).toBe(false)
  expect(f.data.fixture_deposit_settings[0]).toMatchObject({ enabled: false, cancel_notice_hours: 36 })
})
