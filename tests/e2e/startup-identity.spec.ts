import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('游客身份延迟时首页仍可浏览，恢复后保持当前页面', async ({ context, page }) => {
  await installBusinessFixture(context)
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  let requested = false
  await context.route('**/auth/v1/signup', async route => {
    requested = true
    await held
    await route.fallback()
  })
  try {
    await page.goto('/pwa/' + fixtureStore)
    await expect.poll(() => requested).toBe(true)
    await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible({ timeout: 6000 })
    const navigation = page.getByRole('navigation', { name: 'Showcase navigation' })
    await navigation.getByRole('button', { name: 'Chat' }).click()
    await expect(page.getByText('Connecting your guest session. Please try again shortly.')).toBeVisible()
    await expect(navigation).toBeVisible()
    await page.getByText('Test Haircut', { exact: true }).click()
    await expect(page.getByText('$25', { exact: true }).first()).toBeVisible()
    const detailPrice = await page.getByText('$25', { exact: true }).first().elementHandle()
    release()
    await expect.poll(async () => page.evaluate(() =>
      Boolean(localStorage.getItem('ndjc_showcase_guest_supabase_auth')))).toBe(true)
    await expect(page.getByText('$25', { exact: true }).first()).toBeVisible()
    await expect.poll(async () => detailPrice?.evaluate(node => node.isConnected)).toBe(true)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await navigation.getByRole('button', { name: 'Chat' }).click()
    await expect(page.getByPlaceholder('Message')).toBeVisible()
    expect(pageErrors).toEqual([])
  } finally { release() }
})

test('游客身份失败时保留公开浏览，网络恢复后可重试', async ({ context, page }) => {
  await installBusinessFixture(context)
  let fail = true
  await context.route('**/auth/v1/signup', async route => {
    if (fail) await route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Unavailable"}' })
    else await route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Guest session unavailable. Retrying in the background.')).toBeVisible()
  fail = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByText('Guest session unavailable. Retrying in the background.')).toHaveCount(0)
})
