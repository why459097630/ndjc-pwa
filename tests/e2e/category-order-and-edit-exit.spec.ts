import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-X13 分类排序保存后联动首页、商品编辑与重新打开管理页', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Categories/ }).click()
  const up = page.getByRole('button', { name: 'Move up' })
  const down = page.getByRole('button', { name: 'Move down' })
  await expect(up).toBeDisabled()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(down).toBeDisabled()
  await up.click()
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-care')?.sort_order).toBe(1)
  await expect(up).toBeDisabled()
  await page.goBack()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  const categories = page.getByRole('button', { name: /^(Care|Hair)$/ })
  await expect(categories).toHaveCount(2)
  expect(await categories.allTextContents()).toEqual(['Care', 'Hair'])
  await page.goto('/pwa/' + fixtureStore)
  const chips = page.getByRole('button', { name: /^(Care|Hair)$/ })
  await expect(chips).toHaveCount(2)
  expect(await chips.allTextContents()).toEqual(['Care', 'Hair'])
  await page.reload()
  await expect(chips).toHaveCount(2)
  expect(await chips.allTextContents()).toEqual(['Care', 'Hair'])
})

test('G-X13 分类排序失败时保留原顺序并允许重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Categories/ }).click()
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  f.failNext('POST', '/rest/v1/rpc/ndjc_reorder_categories')
  await page.getByRole('button', { name: 'Move down' }).click()
  await expect.poll(() => f.requests.filter(r => r.path.endsWith('/ndjc_reorder_categories')).length).toBe(1)
  await expect(page.getByRole('button', { name: 'Move down' })).toBeEnabled()
  expect(f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(1)
  await page.getByRole('button', { name: 'Move down' }).click()
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
})

test('商品编辑仅有实际变更时提示，恢复原值后直接返回 @EDIT-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const item = page.getByRole('button', { name: /Test Haircut/ }).first()
  await item.click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByPlaceholder('Search by item name')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await item.click()
  await page.getByPlaceholder('Item name').fill('Changed')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Stay', exact: true }).click()
  await page.getByPlaceholder('Item name').fill('Test Haircut')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByPlaceholder('Search by item name')).toBeVisible()
  expect(f.data.dishes.find(r => r.id === 'dish-hair')?.name).toBe('Test Haircut')
})


test('分类选择位于管理操作上方且切换时保持工作区位置', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Categories/ }).click()

  const choices = page.locator('.ndjc-apk-admin-categories-flow-row')
  const selected = page.locator('.ndjc-apk-admin-categories-selected-row')
  const actions = page.locator('.ndjc-apk-admin-categories-action-row')
  await expect(choices.getByRole('button', { name: 'Hair', exact: true })).toBeVisible()
  const positions = () => page.evaluate(() => {
    const scroll = document.querySelector('.ndjc-apk-admin-categories-scroll-column')!
    return ['.ndjc-apk-admin-categories-flow-row', '.ndjc-apk-admin-categories-selected-row',
      '.ndjc-apk-admin-categories-action-row'].map(selector => {
      const element = document.querySelector(selector)!
      return element.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop
    })
  })
  const before = await positions()
  expect(before[0]).toBeLessThan(before[1])
  expect(before[1]).toBeLessThan(before[2])
  await choices.getByRole('button', { name: 'Hair', exact: true }).click()
  await expect(selected).toContainText('Hair')
  await expect(choices.getByRole('button', { name: 'Hair', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await choices.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(selected).toContainText('Care')
  await expect(actions.getByRole('button', { name: 'Rename' })).toBeEnabled()
  const after = await positions()
  for (let i = 0; i < before.length; i++) expect(after[i]).toBeCloseTo(before[i], 0)
})
