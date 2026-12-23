import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

const catalogPage = '/rest/v1/rpc/ndjc_public_catalog_with_deposits'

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

test('手机降速启动后可以立即操作并采集首屏指标', async ({ context, page }) => {
  test.skip(test.info().project.name !== 'mobile', '仅采集手机模拟数据')
  await installBusinessFixture(context)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.addInitScript(() => {
    const tasks: number[] = []
    ;(window as unknown as { ndjcLongTasks: number[] }).ndjcLongTasks = tasks
    new PerformanceObserver(list => list.getEntries().forEach(entry => tasks.push(entry.duration)))
      .observe({ type: 'longtask', buffered: true })
  })
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByPlaceholder('Search by item name').fill('Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  const metrics = await page.evaluate(() => ({
    fcpMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
    longTasksMs: (window as unknown as { ndjcLongTasks: number[] }).ndjcLongTasks.map(Math.round)
  }))
  console.log('Mobile startup sample (4x CPU):', JSON.stringify(metrics))
  await cdp.detach()
})
