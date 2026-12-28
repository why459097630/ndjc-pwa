import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('G-X73 前后台恢复后刷新当前商户商品', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  f.data.dishes.find(r => r.id === 'dish-hair')!.name = 'Updated after background'
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ndjc:showcase-app-lifecycle', {
    detail: { phase: 'background' }
  })))
  await expect.poll(async () => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('ndjc:showcase-app-lifecycle', {
      detail: { phase: 'foreground', shouldRecoverFromBackground: true, backgroundDurationMs: 60_000 }
    })))
    return page.getByText('Updated after background', { exact: true }).count()
  }, { timeout: 20000, intervals: [1000] }).toBe(1)
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})
