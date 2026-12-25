import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'
import { SHOWCASE_PAGE_SIZE } from '../../src/features/feature-showcase-web/showcaseCloudConfig'

const pageRpc = '/rest/v1/rpc/ndjc_public_catalog_with_deposits'
const filterRpc = '/rest/v1/rpc/ndjc_public_catalog_filters'

function seedHome(data: Record<string, Record<string, unknown>[]>) {
  data.dishes.splice(0, data.dishes.length)
  for (let i = 0; i < 20; i++) {
    data.dishes.push({
      id: 'home-' + i, store_id: fixtureStore,
      name: i === 19 ? 'Special %_ service' : 'Home service ' + i,
      price: i + 1.25, category_id: 'cat-hair', hidden: false, tags: ['home'],
      created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
    })
  }
}

test('Home 顶部控件顺序和排序文字在窄屏完整显示', async ({ context, page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  const admin = page.getByRole('button', { name: 'Open store admin' })
  const search = page.getByPlaceholder('Search by item name')
  const filter = page.getByRole('button', { name: 'Open item filters' })
  const sorts = page.getByRole('tablist', { name: 'Sort home items' })
  for (const element of [admin, search, filter, sorts]) await expect(element).toBeVisible()
  const [a, s, f, row] = await Promise.all([admin, search, filter, sorts].map(element => element.boundingBox()))
  expect(a!.x + a!.width).toBeLessThanOrEqual(s!.x)
  expect(s!.x + s!.width).toBeLessThanOrEqual(f!.x)
  expect(row!.y).toBeGreaterThanOrEqual(f!.y + f!.height)
  await expect(sorts.getByRole('tab')).toHaveText(['Default', 'Price ↑', 'Price ↓', 'A–Z', 'Z–A'])
  for (const tab of await sorts.getByRole('tab').all()) {
    expect(await tab.locator('span').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy()
  }
  await sorts.getByRole('tab', { name: 'Price ↑' }).click()
  await expect(sorts.getByRole('tab', { name: 'Price ↑' })).toHaveAttribute('aria-selected', 'true')
  await filter.click()
  await expect(page.getByRole('button', { name: 'Apply' })).toBeVisible()
  await page.getByRole('button', { name: 'Apply' }).click()
  await admin.click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
})

test('旧翻页响应不能覆盖新搜索或污染列表', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedHome(f.data)
  const release = f.holdCatalogPage(SHOWCASE_PAGE_SIZE.homeDishes)
  const staleResponse = page.waitForResponse(r => r.url().includes(pageRpc) &&
    r.request().postDataJSON()?.p_offset === SHOWCASE_PAGE_SIZE.homeDishes)
  try {
    await page.goto('/pwa/' + fixtureStore)
    await expect(page.locator('article')).toHaveCount(SHOWCASE_PAGE_SIZE.homeDishes)
    // The list can load automatically while the first page is rendered.
    await page.getByRole('button', { name: 'Load more' }).evaluateAll(
      buttons => buttons.forEach(button => (button as HTMLButtonElement).click())
    )
    await page.locator('.ndjc-apk-home-grid').evaluate(element => { element.scrollTop = element.scrollHeight })
    await expect.poll(() => f.requests.some(r => r.path === pageRpc &&
      (r.body as { p_offset?: number })?.p_offset === SHOWCASE_PAGE_SIZE.homeDishes)).toBeTruthy()
    await page.getByPlaceholder('Search by item name').fill('%_')
    await expect(page.getByText('Special %_ service', { exact: true })).toBeVisible()
  } finally {
    release()
  }
  await (await staleResponse).finished()
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page.getByText('Special %_ service', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0)
})

test('价格支持小数且搜索不会重复查询筛选元数据', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedHome(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.locator('article').first()).toBeVisible()
  await expect.poll(() => f.requests.filter(r => r.path === filterRpc).length).toBeGreaterThan(0)
  const metadataRequests = f.requests.filter(r => r.path === filterRpc).length
  await page.getByRole('button', { name: 'Open item filters' }).click()
  await page.getByPlaceholder('0', { exact: true }).fill('12.20')
  await page.getByPlaceholder('999', { exact: true }).fill('12.30')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Home service 11', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
  expect(f.requests.some(r => r.path === pageRpc &&
    (r.body as { p_min_price?: number })?.p_min_price === 12.2)).toBeTruthy()
  await page.getByPlaceholder('Search by item name').fill('missing')
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  expect(f.requests.filter(r => r.path === filterRpc).length).toBe(metadataRequests)
})

test('云端空商品列表不会恢复已删除的缓存商品', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  f.data.dishes.splice(0, f.data.dishes.length)
  await page.reload()
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(0)
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('筛选元数据失败不阻塞商品并可继续搜索', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.failAlways('POST', filterRpc)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByPlaceholder('Search by item name').fill('Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
})

test('断网后重新联网可以继续查询商品', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await context.setOffline(true)
  try {
    await page.getByPlaceholder('Search by item name').fill('Haircut')
    await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
  await page.getByPlaceholder('Search by item name').fill('Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('显示译名可以搜索且空分类刷新后清除旧分类', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const item = f.data.dishes.find(r => r.id === 'dish-hair')!
  item.name_i18n = { en: 'Precision Cut', default: 'Test Haircut' }
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Precision Cut', { exact: true })).toBeVisible()
  await page.getByPlaceholder('Search by item name').fill('Precision Cut')
  await expect.poll(() => f.requests.some(r => r.path === pageRpc &&
    (r.body as { p_search?: string })?.p_search === 'Precision Cut')).toBeTruthy()
  await expect(page.getByText('Precision Cut', { exact: true })).toBeVisible()
  await page.getByPlaceholder('Search by item name').fill('')
  await expect(page.getByRole('button', { name: 'Hair', exact: true })).toBeVisible()
  const before = f.requests.filter(r => r.path === filterRpc).length
  f.data.dishes.splice(0)
  await page.locator('.ndjc-pull-refresh-container').evaluate(el => {
    const send = (type: string, y: number) => {
      const touch = new Touch({ identifier: 1, target: el, clientX: 100, clientY: y })
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch] }))
    }
    send('touchstart', 100); send('touchmove', 220); send('touchend', 220)
  })
  await expect.poll(() => f.requests.filter(r => r.path === filterRpc).length).toBeGreaterThan(before)
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hair', exact: true })).toHaveCount(0)
})

test('刷新失败保留商品，恢复后可重新刷新', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const pull = async () => page.locator('.ndjc-pull-refresh-container').evaluate(el => {
    const send = (type: string, y: number) => {
      const touch = new Touch({ identifier: 1, target: el, clientX: 100, clientY: y })
      el.dispatchEvent(new TouchEvent(type, {
        bubbles: true, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch]
      }))
    }
    send('touchstart', 100); send('touchmove', 220); send('touchend', 220)
  })
  f.failAlways('POST', pageRpc)
  const failed = page.waitForResponse(r => r.url().includes(pageRpc) && r.status() === 503)
  await pull()
  await failed
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  f.clearFailure('POST', pageRpc)
  await page.getByPlaceholder('Search by item name').fill('Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
})
