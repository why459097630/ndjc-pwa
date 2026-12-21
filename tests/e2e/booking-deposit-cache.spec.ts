import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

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
    (r.body as { action?: string })?.action === 'deposit_status').length).toBeGreaterThanOrEqual(2)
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
