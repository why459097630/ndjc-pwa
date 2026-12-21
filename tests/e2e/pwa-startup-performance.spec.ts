import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

const catalogPage = '/rest/v1/rpc/ndjc_public_catalog_page'

test('首页启动复用首批商品请求并支持搜索和重新加载', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const firstPages = () => fixture.requests.filter(r => r.path === catalogPage &&
    (r.body as { p_offset?: number })?.p_offset === 0)
  expect(firstPages()).toHaveLength(1)
  await page.getByPlaceholder('Search by item name').fill('Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect.poll(() => fixture.requests.some(r => r.path === catalogPage &&
    (r.body as { p_search?: string })?.p_search === 'Facial')).toBeTruthy()
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect.poll(() => firstPages().length).toBe(3)
})
