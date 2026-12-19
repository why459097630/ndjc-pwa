import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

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

test('新增商品写入并在顾客首页显示 @ITEM-01', async ({ context, page }) => {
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
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('New Test Service', { exact: true })).toBeVisible()
})

test('空商品表单不能创建 @ITEM-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText(/required/i).first()).toBeVisible()
  expect(f.requests.filter((r) => r.method === 'POST' && r.path === '/rest/v1/dishes')).toHaveLength(0)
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
  await expect(page.getByRole('button', { name: 'Hair Services', exact: true })).toBeVisible()
})
