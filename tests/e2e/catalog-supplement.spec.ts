import { test, expect, type Page } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, type Row } from './business-fixture'
import { SHOWCASE_PAGE_SIZE } from '../../src/features/feature-showcase-web/showcaseCloudConfig'

function seed(data: Record<string, Row[]>) {
  data.dishes.splice(0)
  for (let i = 0; i < 45; i++) data.dishes.push({
    id: 'supp-' + i, store_id: fixtureStore, name: 'Supplement ' + String(i).padStart(2, '0'),
    original_price: 20 + i, discount_price: i % 2 === 0 ? 10 + i : null,
    recommended: i % 3 === 0, category_id: 'cat-hair', hidden: false,
    created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  })
}

async function filter(page: Page, picks: string[], min = '', max = '') {
  await page.getByRole('button', { name: 'Open item filters' }).focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Filter' })
  for (const pick of picks) await dialog.getByRole('button', { name: pick, exact: true }).click()
  if (min) await dialog.getByPlaceholder('0', { exact: true }).fill(min)
  if (max) await dialog.getByPlaceholder('999', { exact: true }).fill(max)
  await dialog.getByRole('button', { name: 'Apply' }).click()
}

for (const [label, group, predicate] of [
  ['Pick', 'G-X01', (i: number) => i % 3 === 0],
  ['On sale', 'G-X02', (i: number) => i % 2 === 0]
] as const) {
  test(group + ' 首页筛选跨页保持条件', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    seed(f.data)
    await page.goto('/pwa/' + fixtureStore)
    await filter(page, [label])
    const cards = page.locator('article')
    await expect(cards).toHaveCount(SHOWCASE_PAGE_SIZE.homeDishes)
    await expect.poll(async () => (await cards.allTextContents()).every(text => {
      const match = text.match(/Supplement (\d{2})/)
      return Boolean(match && predicate(Number(match[1])))
    })).toBe(true)
    const expected = Array.from({ length: 45 }, (_, i) => i).filter(predicate)
    for (let loaded: number = SHOWCASE_PAGE_SIZE.homeDishes; loaded < expected.length;) {
      const more = page.getByRole('button', { name: 'Load more' })
      await more.focus()
      if (await cards.count() <= loaded) await page.keyboard.press('Enter')
      loaded = Math.min(loaded + SHOWCASE_PAGE_SIZE.homeDishes, expected.length)
      await expect.poll(() => cards.count()).toBeGreaterThanOrEqual(loaded)
    }
    await expect(cards).toHaveCount(expected.length)
    await expect.poll(async () => (await cards.allTextContents())
      .map(text => Number(text.match(/Supplement (\d{2})/)?.[1]))
      .sort((a, b) => a - b)).toEqual(expected)
    if (label === 'On sale') {
      await page.getByText('Supplement 00', { exact: true }).click()
      await expect(page.getByText('$10', { exact: true }).first()).toBeVisible()
      await expect(page.getByText('$20', { exact: true }).first()).toBeVisible()
      await page.goBack()
    }
  })
}

test('G-X03 G-X04 组合价格筛选清除后重新查询', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await filter(page, ['Pick', 'On sale'], '20', '40')
  const expected = Array.from({ length: 45 }, (_, i) => i).filter(i => i % 6 === 0 && i >= 10 && i <= 30)
  await expect(page.locator('article')).toHaveCount(expected.length)
  await page.getByRole('button', { name: 'Open item filters' }).click()
  const dialog = page.getByRole('dialog', { name: 'Filter' })
  await dialog.getByRole('button', { name: 'Clear' }).click()
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('article')).toHaveCount(SHOWCASE_PAGE_SIZE.homeDishes)
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits' && r.method === 'POST').length).toBeGreaterThan(1)
})

test('G-DETAIL-01 G-DETAIL-02 G-FAV-02 详情与收藏返回保持对应商品', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.find(r => r.id === 'dish-hair')!.image_urls = [fixtureOrigin + '/fixture-image.png']
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test Haircut' })).toBeVisible()
  await expect(page.getByText('$25', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('img', { name: 'Test Haircut' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await page.goBack()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Remove from favorites' }).click()
  await page.goBack()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await page.reload()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('G-X10 商品隐藏后顾客首页不再显示', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test Haircut' })).toBeVisible()
  await page.goBack()
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByRole('button', { name: 'Hidden from list' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dishes.find(r => r.id === 'dish-hair')?.hidden).toBe(true)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('G-X20 商品离开确认继续与放弃', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByPlaceholder('Item name').fill('Unsaved name')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Stay', exact: true }).click()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('Unsaved name')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(f.data.dishes.find(r => r.id === 'dish-hair')?.name).toBe('Test Haircut')
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
})

test('G-X14 收藏筛选后进入详情并返回', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Add to favorites' }).click()
    await page.goBack()
  }
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await page.getByRole('button', { name: 'Open saved filters' }).click()
  const dialog = page.getByRole('dialog', { name: 'Filter' })
  await dialog.getByPlaceholder('0', { exact: true }).fill('30')
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await page.getByText('Test Facial', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test Facial' })).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('G-X05 多图详情预览后返回来源', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const images = [fixtureOrigin + '/fixture-image.png?first', fixtureOrigin + '/fixture-image.png?second']
  Object.assign(f.data.dishes.find(r => r.id === 'dish-hair')!, { image_url: images[0], image_urls: images })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test Haircut' })).toBeVisible()
  const tiles = page.locator('.ndjc-apk-detail-image-button')
  await expect(tiles).toHaveCount(2)
  await tiles.nth(1).click()
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.goBack()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
})

test('G-X08 批量删除部分失败保留失败商品及图片', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const failedImage = fixtureOrigin + '/storage/v1/object/public/dish-images/' + fixtureStore + '/care.png'
  Object.assign(f.data.dishes.find(r => r.id === 'dish-care')!, { image_url: failedImage, image_urls: [failedImage] })
  f.data.dish_images.push({ id: 'care-image', store_id: fixtureStore, dish_id: 'dish-care', image_url: failedImage })
  await context.route('**/rest/v1/rpc/ndjc_delete_catalog_item', async route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.p_id === 'dish-care')
      return route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"Injected failure"}' })
    return route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.locator('article').filter({ hasText: name }).getByRole('button', { name: 'Select' }).click()
  }
  await page.getByRole('button', { name: 'Delete 2' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => f.data.dishes.some(r => r.id === 'dish-hair')).toBe(false)
  await expect.poll(() => f.data.dishes.some(r => r.id === 'dish-care')).toBe(true)
  await expect(page.getByText('Test Facial', { exact: true }).first()).toBeVisible()
  expect(f.data.dish_images.some(r => r.dish_id === 'dish-care')).toBe(true)
  expect(f.requests.some(r => r.method === 'DELETE' && r.path.includes('care.png'))).toBe(false)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('G-X09 后台组合筛选可查询未加载商品', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByPlaceholder('Search by item name').fill('Supplement 42')
  await page.getByRole('button', { name: 'Open item filters' }).click()
  const dialog = page.getByRole('dialog', { name: 'Filter' })
  await dialog.getByRole('button', { name: 'Pick' }).click()
  await dialog.getByRole('button', { name: 'On sale' }).click()
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Supplement 42', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_admin_catalog_page' && JSON.stringify(r.body).includes('Supplement'))).toBe(true)
})

test('G-X11 修改商品折扣和服务时长后顾客读取新值', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByPlaceholder('Optional', { exact: true }).fill('15')
  await page.getByPlaceholder('Store default').fill('45')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dishes.find(r => r.id === 'dish-hair')?.discount_price).toBe(15)
  expect(f.data.dishes.find(r => r.id === 'dish-hair')?.booking_duration_minutes).toBe(45)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText('$15', { exact: true }).first()).toBeVisible()
})

test('G-X12 商品图片调整和移除后顾客读取新顺序', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const images = ['one', 'two', 'three'].map(x => fixtureOrigin + '/fixture-image.png?' + x)
  Object.assign(f.data.dishes.find(r => r.id === 'dish-hair')!, { image_url: null, image_urls: [] })
  f.data.dish_images.push(...images.map((image_url, index) => ({ store_id: fixtureStore, dish_id: 'dish-hair', image_url, sort_order: index + 1 })))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  const grid = page.locator('.ndjc-editable-image-grid')
  await expect(grid.getByRole('button', { name: 'Image 1' })).toBeVisible()
  await grid.locator('.ndjc-editable-image-grid-item').nth(1).getByRole('button', { name: 'Remove image' }).click()
  await expect(grid.locator('.ndjc-editable-image-grid-item')).toHaveCount(2)
  await grid.getByRole('button', { name: 'Image 1' }).scrollIntoViewIfNeeded()
  const first = await grid.getByRole('button', { name: 'Image 1' }).boundingBox()
  const second = await grid.getByRole('button', { name: 'Image 2' }).boundingBox()
  expect(first && second).toBeTruthy()
  await page.mouse.move(first!.x + first!.width / 2, first!.y + first!.height / 2)
  await page.mouse.down()
  await expect(grid.locator('.is-dragging')).toHaveCount(1)
  await page.mouse.move(second!.x + second!.width / 2, second!.y + second!.height / 2, { steps: 12 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dish_images.filter(r => r.dish_id === 'dish-hair')
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map(r => r.image_url)).toEqual([images[2], images[0]])
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.locator('.ndjc-apk-detail-image-button')).toHaveCount(2)
  await expect(page.locator('.ndjc-apk-detail-image-button img').first()).toHaveAttribute('src', images[2])
})
