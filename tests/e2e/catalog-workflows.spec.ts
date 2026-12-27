import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, otherStore } from './business-fixture'

async function openSection(page: Page, section: string) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: new RegExp('^' + section) }).click()
}

test('空云端商品不显示旧列表 @HOME-07', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0, f.data.dishes.length)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('新增商品写入并在顾客首页显示 @ITEM-01 @EDIT-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByPlaceholder('Item name').fill('New Test Service')
  await page.getByPlaceholder('0', { exact: true }).fill('55')
  await page.getByPlaceholder('Description', { exact: true }).fill('Test description')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'service.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect.poll(() => f.data.dishes.some((r) => r.name === 'New Test Service' && r.store_id === fixtureStore)).toBeTruthy()
  await expect.poll(() => f.data.dish_images.some((r) => r.store_id === fixtureStore && typeof r.image_url === 'string')).toBeTruthy()
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('New Test Service', { exact: true })).toBeVisible()
  await page.getByText('New Test Service', { exact: true }).click()
  const imageUrl = String(f.data.dish_images.find((r) => r.store_id === fixtureStore)?.image_url)
    .replace('/object/public/dish-images/', '/object/sign/dish-images/') + '?token=test'
  await expect(page.locator('img').filter({ visible: true }).first()).toBeVisible()
  await expect.poll(() => page.locator('img').evaluateAll((images, url) =>
    images.some(img => img.getAttribute('src') === url && (img as HTMLImageElement).naturalWidth > 0), imageUrl)).toBeTruthy()
})

test('空商品表单不能创建 @ITEM-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText(/required/i).first()).toBeVisible()
  expect(f.requests.filter((r) => r.method === 'POST' && r.path === '/rest/v1/rpc/ndjc_save_catalog_item_with_deposit')).toHaveLength(0)
})

test('编辑商品后顾客看到新名称 @ITEM-03 @EDIT-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Items')
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('Test Haircut')
  await page.getByPlaceholder('Item name').fill('Updated Haircut')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dishes.find((r) => r.id === 'dish-hair')?.name).toBe('Updated Haircut')
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Updated Haircut', { exact: true })).toBeVisible()
})

test('取消商品编辑不写入 @EDIT-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Items')
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByPlaceholder('Item name').fill('Unsaved item')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(f.data.dishes.find((r) => r.id === 'dish-hair')?.name).toBe('Test Haircut')
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
})

test('新增分类并阻止重复名称 @CAT-01 @CAT-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Categories')
  await page.getByPlaceholder('Enter category name').fill('New Category')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByRole('button', { name: 'New Category', exact: true })).toBeVisible()
  await page.getByPlaceholder('Enter category name').fill('New Category')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect.poll(() => f.data.categories.filter((r) => r.name === 'New Category').length).toBe(1)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await expect(page.getByRole('button', { name: 'New Category', exact: true })).toBeVisible()
})

test('使用中的分类不能删除 @CAT-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Categories')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Cannot delete', { exact: true })).toBeVisible()
  expect(f.data.categories.some((r) => r.id === 'cat-hair')).toBeTruthy()
})

test('取消重命名保留分类 @CAT-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Categories')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await page.getByPlaceholder('Enter category name').last().fill('Unsaved category')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(f.data.categories.find((r) => r.id === 'cat-hair')?.name).toBe('Hair')
})

test('重命名分类后商品使用新名称 @CAT-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Categories')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await page.getByPlaceholder('Enter category name').last().fill('Hair Services')
  await page.getByRole('button', { name: 'Rename', exact: true }).last().click()
  await expect.poll(() => f.data.categories.find((r) => r.id === 'cat-hair')?.name).toBe('Hair Services')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Hair Services', exact: true }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
})

test('取消删除保留商品 @ITEM-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Items')
  await page.locator('article').filter({ hasText: 'Test Haircut' }).getByRole('button', { name: 'Select' }).click()
  await page.getByRole('button', { name: 'Delete 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  expect(f.data.dishes.some((r) => r.id === 'dish-hair')).toBeTruthy()
  expect(f.requests.filter((r) => r.method === 'DELETE' && r.path === '/rest/v1/rpc/ndjc_save_catalog_item_with_deposit')).toHaveLength(0)
})

test('删除商品后顾客首页不再显示 @ITEM-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSection(page, 'Items')
  await page.locator('article').filter({ hasText: 'Test Haircut' }).getByRole('button', { name: 'Select' }).click()
  await page.getByRole('button', { name: 'Delete 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => f.data.dishes.some((r) => r.id === 'dish-hair')).toBeFalsy()
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
})

test('详情展示所选商品价格并可切换收藏 @DETAIL-01 @DETAIL-02', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText('$25', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove from favorites' }).click()
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible()
})

test('从详情预约保留所选服务 @DETAIL-03', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Facial', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('button', { name: /Test Facial/ })).toBeVisible()
})

test('键盘操作搜索与返回导航 @NAV-01 @NAV-03', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  const search = page.getByPlaceholder('Search by item name')
  await search.focus()
  await expect(search).toBeFocused()
  await page.keyboard.type('Haircut')
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.goBack()
  await expect(search).toBeVisible()
})

test('切换商户后收藏互不混合 @FAV-05', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible()
  await page.goto('/pwa/' + otherStore)
  await expect(page.getByText('Other Service', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
})

test('保存处理中防止重复写入商品 @EDIT-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.delayNext('POST', '/rest/v1/rpc/ndjc_save_catalog_item_with_deposit', 1500)
  await openSection(page, 'Items')
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByPlaceholder('Item name').fill('Updated once')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: /Saving/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: /Saving/ })).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('button', { name: /Saving/ }).locator('.ndjc-spinner')).toBeVisible()
  await expect.poll(() => f.data.dishes.find((r) => r.id === 'dish-hair')?.name).toBe('Updated once')
  expect(f.requests.filter((r) => r.method === 'POST' && r.path === '/rest/v1/rpc/ndjc_save_catalog_item_with_deposit')).toHaveLength(1)
})

test('图片上传失败保留商品表单以便重试 @EDIT-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.failAlways('PUT', '/storage/v1/object/*')
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByPlaceholder('Item name').fill('Retry item')
  await page.getByPlaceholder('0', { exact: true }).fill('50')
  await page.getByPlaceholder('Description', { exact: true }).fill('Retry description')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'service.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect.poll(() => f.requests.some((r) => r.method === 'PUT' && r.path.startsWith('/storage/v1/object/'))).toBeTruthy()
  await expect(page.getByText('Image upload failed. Please try again.').first()).toBeVisible()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('Retry item')
  expect(f.data.dishes.some((r) => r.name === 'Retry item')).toBeFalsy()
  await page.getByRole('dialog', { name: 'Cannot save item' }).getByRole('button', { name: 'OK' }).click()
  f.clearFailure('PUT', '/storage/v1/object/*')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect.poll(() => f.data.dishes.filter((r) => r.name === 'Retry item').length).toBe(1)
})

test('移除已有图片后放弃不会删除云端图片', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const url = 'https://ndjc-test.invalid/storage/v1/object/public/dish-images/' + fixtureStore + '/draft/existing.jpg'
  const dish = f.data.dishes.find(r => r.id === 'dish-hair')!
  Object.assign(dish, { image_url: url })
  f.data.dish_images.push({ id: 'existing-image', store_id: fixtureStore, dish_id: 'dish-hair', image_url: url, sort_order: 1 })
  await openSection(page, 'Items')
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toBeVisible()
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByPlaceholder('Item name')).toBeVisible()
  await page.getByRole('button', { name: 'Remove image' }).first().click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(f.data.dish_images.some(r => r.image_url === url)).toBeTruthy()
  expect(f.requests.filter(r => r.method === 'DELETE' && r.path.startsWith('/storage/v1/object/'))).toHaveLength(0)
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByRole('button', { name: 'Image 1' })).toBeVisible()
})

test('放弃新商品草稿后重新创建为空', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByPlaceholder('Item name').fill('Discarded item')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('')
})

test('权限错误保留表单且不加入待同步', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await context.route('**/rest/v1/rpc/ndjc_save_catalog_item_with_deposit', route => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"code":"42501","message":"Store access denied"}',
    headers: { 'access-control-allow-origin': '*' }
  }))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByPlaceholder('Item name').fill('Denied item')
  await page.getByPlaceholder('0', { exact: true }).fill('25')
  await page.getByPlaceholder('Description', { exact: true }).fill('Description')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'item.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Cannot save item' })).toBeVisible()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('Denied item')
  expect(f.data.dishes.some(r => r.name === 'Denied item')).toBeFalsy()
})
