import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test.use({ serviceWorkers: 'allow' })
test.skip(!process.env.NDJC_E2E_PRODUCTION, '离线启动需要先构建正式版本，再启用 NDJC_E2E_PRODUCTION')

test('G-PWA-02 G-X74 已访问商户应用离线启动后恢复联网', async ({ context, page }) => {
  test.setTimeout(90000)
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect.poll(async () => {
    try { return await page.evaluate(() => Boolean(navigator.serviceWorker.controller)) }
    catch { return false }
  }).toBe(true)
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(async store => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      if (await cache.match('/pwa/' + store)) return true
    }
    return false
  }, fixtureStore)).toBe(true)
  await context.setOffline(true)
  try {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible({ timeout: 30000 })
  } finally { await context.setOffline(false) }
  f.data.dishes.find(r => r.id === 'dish-hair')!.name = 'Online haircut'
  await page.reload()
  await expect(page.getByText('Online haircut', { exact: true })).toBeVisible()
})
