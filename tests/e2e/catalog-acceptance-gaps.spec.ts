import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { SHOWCASE_PAGE_SIZE } from '../../src/features/feature-showcase-web/showcaseCloudConfig'

function seedCatalog(data: Record<string, Record<string, unknown>[]>) {
  data.dishes.splice(0, data.dishes.length)
  for (let i = 0; i < 35; i++) {
    data.dishes.push({ id: 'dish-' + i, store_id: fixtureStore, name: 'Service ' + String(i).padStart(2, '0'),
      original_price: i + 1, category_id: i === 34 ? 'cat-care' : 'cat-hair', hidden: false,
      created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString() })
  }
}

test('首页跨页加载和未加载分类查询 @HOME-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedCatalog(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.locator('article').first()).toBeVisible()
  await expect.poll(() => page.locator('article').count()).toBe(SHOWCASE_PAGE_SIZE.homeDishes)
  const first = await page.locator('article').allTextContents()
  expect(first.length).toBe(SHOWCASE_PAGE_SIZE.homeDishes)
  const loadMore = page.getByRole('button', { name: 'Load more' })
  await loadMore.focus()
  await loadMore.press('Enter')
  await expect.poll(() => page.locator('article').count()).toBeGreaterThanOrEqual(SHOWCASE_PAGE_SIZE.homeDishes * 2)
  const loaded = await page.locator('article').allTextContents()
  expect(new Set(loaded).size).toBe(loaded.length)
  expect(loaded.slice(0, first.length)).toEqual(first)
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Service 34', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits' && (r.body as any)?.p_offset === SHOWCASE_PAGE_SIZE.homeDishes)).toBeTruthy()
})

test('跨页价格排序及切换重置 @HOME-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedCatalog(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('tab', { name: 'Price ↓' }).click()
  await expect(page.getByText('Service 34', { exact: true })).toBeVisible()
  const loadMore = page.getByRole('button', { name: 'Load more' })
  await loadMore.focus()
  await loadMore.press('Enter')
  await expect.poll(() => page.locator('article').count()).toBeGreaterThanOrEqual(SHOWCASE_PAGE_SIZE.homeDishes * 2)
  const prices = await page.locator('article').allTextContents()
  expect(prices.map(s => Number(s.match(/\$(\d+)/)?.[1]))).toEqual(Array.from({ length: prices.length }, (_, i) => 35 - i))
  await page.getByRole('tab', { name: 'Price ↑' }).click()
  await expect(page.getByText('Service 00', { exact: true })).toBeVisible()
  const ascending = (await page.locator('article').allTextContents()).map(s => Number(s.match(/\$(\d+)/)?.[1]))
  expect(ascending.length).toBeGreaterThanOrEqual(SHOWCASE_PAGE_SIZE.homeDishes)
  expect(ascending).toEqual(Array.from({ length: ascending.length }, (_, i) => i + 1))
})

test('后台搜索首批以外商品 @ITEM-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedCatalog(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.locator('article').first()).toBeVisible()
  await page.getByPlaceholder('Search by item name').fill('Service 34')
  await expect(page.getByText('Service 34', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_admin_catalog_page' && JSON.stringify(r.body).includes('Service'))).toBeTruthy()
})

test('取消所有收藏显示空状态 @FAV-03', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Add to favorites' }).click()
    await page.goBack()
  }
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Remove from favorites' }).click()
    await page.goBack()
  }
  await expect(page.getByText('No saved items yet', { exact: true })).toBeVisible()
})

test('后台多层返回保留登录 @ADMIN-04', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByPlaceholder('Item name')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toHaveCount(0)
  await expect(page.getByPlaceholder('Search by item name')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Sign out/ })).toBeVisible()
})

test('键盘提交和取消商品表单 @NAV-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  const name = page.getByPlaceholder('Item name')
  await name.focus()
  await expect(name).toBeFocused()
  await page.keyboard.type('Keyboard draft')
  await page.getByRole('button', { name: 'Back', exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Discard', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^Sign out/ })).toBeVisible()
  expect(f.data.dishes.some(r => r.name === 'Keyboard draft')).toBeFalsy()
})

test('收藏商品删除后不可打开且其他收藏仍可用 @FAV-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Add to favorites' }).click()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
  }
  f.data.dishes = f.data.dishes.filter(row => row.id !== 'dish-hair')
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  const removed = page.locator('article').filter({ hasText: 'Test Haircut' })
  await expect(removed).toHaveClass(/is-disabled/)
  await expect(removed).not.toHaveAttribute('role', 'button')
  await expect(page.getByRole('button', { name: /Test Facial/ })).toBeVisible()
})

test('详情打开后商品删除不能继续预约 @DETAIL-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  f.data.dishes = f.data.dishes.filter(row => row.id !== 'dish-hair')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('This service is no longer available for booking.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_submit_booking')).toHaveLength(0)
})

test('无法核实商品时允许重试且不进入预约 @DETAIL-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  f.failAlways('GET', '/rest/v1/dishes')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('Could not verify this service. Please retry.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  f.clearFailure('GET', '/rest/v1/dishes')
  await page.getByRole('button', { name: 'Retry service check' }).click()
  await expect(page.getByText('Could not verify this service. Please retry.', { exact: true })).toHaveCount(0)
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
})

test('首页名称排序跨页并保留筛选 @HOME-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedCatalog(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('tab', { name: 'A–Z' }).click()
  await expect(page.getByText('Service 00', { exact: true })).toBeVisible()
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await more.press('Enter')
  await expect.poll(() => page.locator('article').count()).toBeGreaterThan(SHOWCASE_PAGE_SIZE.homeDishes)
  await page.getByRole('tab', { name: 'Z–A' }).click()
  await expect(page.getByText('Service 34', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.locator('article')).toHaveCount(1)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits' && (r.body as any)?.p_sort === 'NameDesc' && (r.body as any)?.p_category === 'Care')).toBeTruthy()
})
