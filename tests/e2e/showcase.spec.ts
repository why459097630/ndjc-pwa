import { test, expect } from '@playwright/test'
import { fixtureStore, installCloudFixture } from './cloud-fixture'

test('首页展示测试商品且隐藏不可见商品 @HOME-01', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Hidden Service')).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await expect(page.getByText('Test Studio', { exact: true }).first()).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('搜索无匹配商品显示空状态 @HOME-03', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  const search = page.getByPlaceholder('Search by item name')
  await search.fill('Test Haircut')
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
  await search.fill('Hair')
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await search.fill('NoSuchService')
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('商品详情返回首页 @DETAIL-04 @HOME-06', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  const search = page.getByPlaceholder('Search by item name')
  await search.fill('Hair')
  await page.getByText('Test Haircut', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible()
  await page.goBack()
  await expect(search).toHaveValue('Hair')
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
  expect(fixture.unexpected).toEqual([])
})

test('分类筛选可以恢复全部 @HOME-02', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('收藏后可在收藏页取消 @FAV-02', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible()
  await page.goBack()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Remove from favorites' }).click()
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('后台入口要求商家登录 @AUTH-06', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect(page.getByPlaceholder('Enter email')).toBeVisible()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('活动列表显示当前商户公告 @NEWS-01 @NEWS-02', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
  await page.getByRole('button', { name: 'Expand announcement' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('商家详情展示当前商户资料 @PROFILEVIEW-01', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await expect(page.getByText('Test Studio', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('10 Test Street', { exact: true })).toBeVisible()
  await expect(page.getByText('9–5', { exact: true })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})

test('价格排序切换后商品顺序正确 @HOME-05', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'High–Low' }).click()
  await expect(page.getByRole('tab', { name: 'High–Low' })).toHaveAttribute('aria-selected', 'true')
  await expect.poll(async () => page.locator('article').first().innerText()).toContain('Test Facial')
  await page.getByRole('tab', { name: 'Low–High' }).click()
  await expect.poll(async () => page.locator('article').first().innerText()).toContain('Test Haircut')
  expect(fixture.unexpected).toEqual([])
})

test('收藏列表显示已保存的两个商品 @FAV-01', async ({ context, page }) => {
  const fixture = await installCloudFixture(context)
  await page.goto(`/pwa/${fixtureStore}`)
  for (const name of ['Test Haircut', 'Test Facial']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Add to favorites' }).click()
    await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible()
    await page.goBack()
  }
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  expect(fixture.unexpected).toEqual([])
})
