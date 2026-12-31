import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('Home 恢复原有收藏和 Pick 样式', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.find(dish => dish.id === 'dish-hair')!.recommended = true
  await page.goto('/pwa/' + fixtureStore)
  const card = page.locator('.ndjc-home-style-media-card').filter({ hasText: 'Test Haircut' })
  const other = page.locator('.ndjc-home-style-media-card').filter({ hasText: 'Test Facial' })
  await expect(card).toBeVisible()
  await expect(card.locator('.ndjc-apk-dish-fav')).toHaveCount(0)
  await expect(other.getByText('Pick', { exact: true })).toHaveCount(0)
  const pick = card.getByText('Pick', { exact: true })
  await expect(pick.locator('..')).toHaveCSS('background-color', 'rgb(248, 250, 252)')
  await expect(pick).toHaveCSS('color', 'rgb(43, 48, 51)')
  await expect(pick).toHaveCSS('font-weight', '600')
  await card.click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const heart = card.locator('.ndjc-apk-dish-fav')
  await expect(heart).toBeVisible()
  await expect(heart).toHaveCSS('color', 'rgb(43, 48, 51)')
  await expect(heart.locator('..')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(heart.locator('..')).toHaveCSS('width', '18px')
  await expect(other.locator('.ndjc-apk-dish-fav')).toHaveCount(0)
})

test('Items 的 Pick 保持蓝紫色', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.find(dish => dish.id === 'dish-hair')!.recommended = true
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const pick = page.locator('.ndjc-catalog-item-card').filter({ hasText: 'Test Haircut' }).getByText('Pick', { exact: true })
  await expect(pick).toBeVisible()
  await expect(pick.locator('..')).toHaveCSS('background-color', 'rgb(228, 232, 255)')
  await expect(pick).toHaveCSS('color', 'rgb(67, 85, 197)')
  await expect(pick).toHaveCSS('font-weight', '600')
})

test('商品详情分类复用选中态且不可点击', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  const category = page.getByRole('heading', { name: 'Category', exact: true }).locator('..')
  const label = category.getByText('Hair', { exact: true })
  await expect(label).toBeVisible()
  await expect(label.locator('..')).toHaveCSS('background-color', 'rgb(89, 107, 219)')
  await expect(label).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(category.getByRole('button')).toHaveCount(0)
})
