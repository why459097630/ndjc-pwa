import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { openCategoryScreen } from './category-test-helpers'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-X13 分类排序保存后联动首页、商品编辑与重新打开管理页', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  const care = page.getByRole('button', { name: 'Care', exact: true })
  await care.click()
  await care.press('Alt+ArrowUp')
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-care')?.sort_order).toBe(1)
  await expect(care).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  const categories = page.getByRole('button', { name: /^(Care|Hair)$/ })
  await expect(categories).toHaveCount(2)
  expect(await categories.allTextContents()).toEqual(['Care', 'Hair'])
  await page.goto('/pwa/' + fixtureStore)
  const chips = page.getByRole('button', { name: /^(Care|Hair)$/ })
  await expect(chips).toHaveCount(2)
  await expect.poll(() => chips.allTextContents()).toEqual(['Care', 'Hair'])
  await page.reload()
  await expect(chips).toHaveCount(2)
  await expect.poll(() => chips.allTextContents()).toEqual(['Care', 'Hair'])
})

test('G-X13 分类排序失败时保留原顺序并允许重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  f.failNext('POST', '/rest/v1/rpc/ndjc_reorder_categories')
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  await hair.press('Alt+ArrowDown')
  await expect.poll(() => f.requests.filter(r => r.path.endsWith('/ndjc_reorder_categories')).length).toBe(1)
  await expect(hair).toBeEnabled()
  expect(f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(1)
  await hair.press('Alt+ArrowDown')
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


test('分类胶囊纵向排列，切换选中不改变工作区位置', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  const choices = page.locator('.ndjc-apk-admin-categories-flow-row')
  const actions = page.locator('.ndjc-apk-admin-categories-action-row')
  const hair = choices.getByRole('button', { name: 'Hair', exact: true })
  const care = choices.getByRole('button', { name: 'Care', exact: true })
  await expect(hair).toBeVisible()
  const positions = () => choices.evaluate(element => {
    const scroll = element.closest('.ndjc-apk-admin-categories-scroll-column')!
    return [element, ...element.querySelectorAll('[data-reorder-key]'),
      document.querySelector('.ndjc-apk-admin-categories-action-row')!].map(node => ({
      top: node.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop,
      width: node.getBoundingClientRect().width
    }))
  })
  const before = await positions()
  expect(before[1].top).toBeLessThan(before[2].top)
  expect(before[1].width).toBeCloseTo(before[0].width, 0)
  expect(before[3].top).toBeLessThan(before[0].top)
  await hair.click()
  await expect(hair).toHaveAttribute('aria-pressed', 'true')
  await care.click()
  await expect(care).toHaveAttribute('aria-pressed', 'true')
  await expect(actions.getByRole('button', { name: 'Rename' })).toBeEnabled()
  expect(await positions()).toEqual(before)
})

test('长按分类后拖动保存顺序', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  const care = page.getByRole('button', { name: 'Care', exact: true })
  await expect(hair).toBeVisible()
  await care.scrollIntoViewIfNeeded()
  const from = (await hair.boundingBox())!
  const to = (await care.boundingBox())!
  const x = from.x + from.width / 2
  const y = from.y + from.height / 2
  const end = to.y + to.height / 2 + 8
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await page.waitForTimeout(550)
  await expect(hair).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    const probe = {
      reads: 0, animations: 0,
      rect: Element.prototype.getBoundingClientRect,
      animate: Element.prototype.animate
    }
    ;(window as Window & { reorderProbe?: typeof probe }).reorderProbe = probe
    Element.prototype.getBoundingClientRect = function () {
      if (this.matches('[data-reorder-key], .ndjc-apk-admin-categories-flow-row')) probe.reads++
      return probe.rect.call(this)
    }
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      if (this.matches('[data-reorder-key]')) probe.animations++
      return probe.animate.apply(this, args)
    }
  })
  // Movement within the same row should use cached geometry.
  for (let step = 1; step <= 5; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + step * 2 }] })
    await page.waitForTimeout(25)
  }
  const reads = await page.evaluate(() =>
    (window as Window & { reorderProbe?: { reads: number } }).reorderProbe!.reads)
  expect(reads).toBe(0)
  for (let step = 1; step <= 10; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x, y: y + 10 + (end - y - 10) * step / 10 }]
    })
    await page.waitForTimeout(20)
  }
  const animationCount = await page.evaluate(() => {
    const win = window as Window & {
      reorderProbe?: { animations: number; rect: typeof Element.prototype.getBoundingClientRect; animate: typeof Element.prototype.animate }
    }
    const probe = win.reorderProbe!
    Element.prototype.getBoundingClientRect = probe.rect
    Element.prototype.animate = probe.animate
    delete win.reorderProbe
    return probe.animations
  })
  expect(animationCount).toBeGreaterThan(0)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
  await cdp.detach()
})

test('分类排序保存期间可选择和打开操作，写入结束不等待后台刷新', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  const care = page.getByRole('button', { name: 'Care', exact: true })
  await expect(hair).toBeVisible()
  const releaseWrite = f.holdNext('POST', '/rest/v1/rpc/ndjc_reorder_categories')
  await hair.press('Alt+ArrowDown')
  await expect(page.getByRole('status').filter({ hasText: 'Saving...' })).toBeVisible()
  await care.click()
  await expect(care).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.getByPlaceholder('Enter category name').fill('New category')
  await expect(page.getByRole('button', { name: 'Add category' })).toBeEnabled()
  let releaseRefresh!: () => void
  let refreshStarted!: () => void
  let refreshFulfilled!: () => void
  const fulfilled = new Promise<void>(resolve => { refreshFulfilled = resolve })
  const refreshGate = new Promise<void>(resolve => { releaseRefresh = resolve })
  const started = new Promise<void>(resolve => { refreshStarted = resolve })
  await page.route('**/rest/v1/categories?*', async route => {
    const snapshot = structuredClone(f.data.categories).sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    refreshStarted()
    await refreshGate
    await route.fulfill({ json: snapshot, headers: { 'access-control-allow-origin': '*' } })
    refreshFulfilled()
  }, { times: 1 })
  releaseWrite()
  await started
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
  await expect(page.getByRole('status').filter({ hasText: 'Saving...' })).toHaveCount(0)
  await care.press('Alt+ArrowDown')
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(1)
  releaseRefresh()
  await fulfilled
  await page.waitForLoadState('networkidle')
  await expect.poll(async () => page.locator('.ndjc-apk-admin-categories-flow-row button').allTextContents()).toEqual(['Hair', 'Care'])
  await expect(page.locator('.ndjc-apk-admin-categories-flow-row button')).toHaveText(['Hair', 'Care'])
})

test('分类排序响应丢失时核实云端已写入顺序', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await openCategoryScreen(page)
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  await expect(hair).toBeVisible()
  f.failAfterWriteNext('POST', '/rest/v1/rpc/ndjc_reorder_categories')
  await hair.press('Alt+ArrowDown')
  await expect.poll(() => f.data.categories.find(r => r.id === 'cat-hair')?.sort_order).toBe(2)
  await expect(page.locator('.ndjc-apk-admin-categories-flow-row button')).toHaveText(['Care', 'Hair'])
  await hair.click()
  await expect(hair).toHaveAttribute('aria-pressed', 'true')
})
