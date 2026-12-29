import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { openCategoryScreen } from './category-test-helpers'
import { installBusinessFixture, signIn } from './business-fixture'

const mutation = '/rest/v1/rpc/ndjc_mutate_category'
const reorder = '/rest/v1/rpc/ndjc_reorder_categories'

async function openCategories(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  await expect(page.getByRole('button', { name: 'Hair', exact: true })).toBeVisible()
}

async function selectAndRename(page: Page, from: string, to: string) {
  await page.getByRole('button', { name: from, exact: true }).click()
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('Enter category name').fill(to)
  return dialog
}

test('分类新增失败保留输入，重试成功，忽略首尾空格和大小写重复', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  const input = page.getByPlaceholder('Enter category name')
  await input.fill('  Massage  ')
  f.failNext('POST', mutation)
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByText(/Unable to confirm the category change/)).toBeVisible()
  await expect(input).toHaveValue('  Massage  ')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByRole('button', { name: 'Massage', exact: true })).toBeVisible()
  await expect(input).toHaveValue('')
  await input.fill(' massage ')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByText(/already exists/)).toBeVisible()
  await expect(input).toHaveValue(' massage ')
  expect(f.data.categories.filter(r => String(r.name).toLowerCase() === 'massage')).toHaveLength(1)
})

test('分类重命名失败保留弹窗，成功后保持选中并联动商品编辑', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  const dialog = await selectAndRename(page, 'Hair', 'Hair Studio')
  f.failNext('POST', mutation)
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Unable to confirm the category change')
  await expect(dialog.getByPlaceholder('Enter category name')).toHaveValue('Hair Studio')
  expect(f.data.categories.find(r => r.id === 'cat-hair')?.name).toBe('Hair')
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await expect(dialog).toHaveCount(0)
  const renamed = page.getByRole('button', { name: 'Hair Studio', exact: true })
  await expect(renamed).toHaveAttribute('aria-pressed', 'true')
  await renamed.press('Alt+ArrowDown')
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
  await page.goBack()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByRole('button', { name: 'Hair Studio', exact: true })).toBeVisible()
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Hair Studio', exact: true }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
})

test('空分类删除取消和确认后清除选中，刷新后仍不存在', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  await page.getByPlaceholder('Enter category name').fill('Empty')
  await page.getByRole('button', { name: 'Add category' }).click()
  await page.getByRole('button', { name: 'Empty', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  expect(f.data.categories.some(r => r.name === 'Empty')).toBeTruthy()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('button', { name: 'Empty', exact: true })).toHaveCount(0)
  await expect(page.locator('.ndjc-apk-admin-categories-flow-row [aria-pressed="true"]')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Hair', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Empty', exact: true })).toHaveCount(0)
})

test('仅隐藏商品引用的分类也不能删除', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.categories.push({ id: 'cat-hidden', store_id: fixtureStore, name: 'Hidden only', sort_order: 3 })
  const hidden = f.data.dishes.find(r => r.id === 'dish-hidden')!
  hidden.category_id = 'cat-hidden'
  await openCategories(page)
  await page.getByRole('button', { name: 'Hidden only', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('dialog')).toContainText('still has items')
  expect(f.data.categories.some(r => r.id === 'cat-hidden')).toBeTruthy()
  expect(hidden.category_id).toBe('cat-hidden')
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click()
})

test('另一设备已改名时拒绝旧请求并更新首页筛选', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await signIn(page)
  await openCategoryScreen(page)
  const dialog = await selectAndRename(page, 'Hair', 'My change')
  const category = f.data.categories.find(r => r.id === 'cat-hair')!
  category.name = 'Remote change'
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await expect(dialog.getByRole('alert')).toContainText('changed on another device')
  expect(category.name).toBe('Remote change')
  await expect(dialog.getByPlaceholder('Enter category name')).toHaveValue('My change')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Remote change', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Home', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Remote change', exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
})

test('另一设备调整顺序时拒绝旧排序并显示最新顺序', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  f.data.categories.find(r => r.id === 'cat-hair')!.sort_order = 2
  f.data.categories.find(r => r.id === 'cat-care')!.sort_order = 1
  await page.getByRole('button', { name: 'Hair', exact: true }).press('Alt+ArrowDown')
  await expect.poll(() => f.requests.filter(r => r.path === reorder).length).toBe(1)
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  await expect(hair).toBeEnabled()
  expect(f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
  await hair.press('Alt+ArrowUp')
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(1)
})

test('写入成功后刷新失败仍保留已保存分类', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  const categoryReads = () => f.requests.filter(r => r.method === 'GET' && r.path === '/rest/v1/categories').length
  const readsBefore = categoryReads()
  f.failAlways('GET', '/rest/v1/categories')
  // Observe any blocking refresh error while the background request runs.
  await page.evaluate(() => {
    const root = document.documentElement
    new MutationObserver(() => {
      const message = Array.from(document.querySelectorAll('[role="status"]'))
        .map(node => node.textContent || '').join(' ')
      if (message.includes('Unable to refresh categories')) root.dataset.categoryRefreshNotice = message
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await page.getByPlaceholder('Enter category name').fill('Saved despite refresh')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByRole('button', { name: 'Saved despite refresh', exact: true })).toBeVisible()
  await expect.poll(categoryReads).toBeGreaterThan(readsBefore)
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => document.documentElement.dataset.categoryRefreshNotice || '')).toBe('')
  expect(f.data.categories.some(r => r.name === 'Saved despite refresh')).toBeTruthy()
  f.clearFailure('GET', '/rest/v1/categories')
})

test('响应丢失时重新读取已写入分类，不重复创建', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  f.failAfterWriteNext('POST', mutation)
  await page.getByPlaceholder('Enter category name').fill('Uncertain')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByText(/Unable to confirm the category change/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Uncertain', exact: true })).toBeVisible()
  expect(f.data.categories.filter(r => r.name === 'Uncertain')).toHaveLength(1)
  await expect(page.getByPlaceholder('Enter category name')).toHaveValue('Uncertain')
})

test('分类删除失败时弹窗显示错误并允许重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openCategories(page)
  await page.getByPlaceholder('Enter category name').fill('Empty retry')
  await page.getByRole('button', { name: 'Add category' }).click()
  await page.getByRole('button', { name: 'Empty retry', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('dialog')
  f.failNext('POST', mutation)
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toContainText('Unable to confirm the category change')
  expect(f.data.categories.some(r => r.name === 'Empty retry')).toBeTruthy()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog).toHaveCount(0)
  expect(f.data.categories.some(r => r.name === 'Empty retry')).toBeFalsy()
})
