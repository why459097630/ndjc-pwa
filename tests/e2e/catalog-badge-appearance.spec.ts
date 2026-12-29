import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('Home 收藏仅在已保存时显示，Pick 使用蓝紫胶囊', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.find(dish => dish.id === 'dish-hair')!.recommended = true
  await page.goto('/pwa/' + fixtureStore)
  const card = page.locator('.ndjc-home-style-media-card').filter({ hasText: 'Test Haircut' })
  const other = page.locator('.ndjc-home-style-media-card').filter({ hasText: 'Test Facial' })
  await expect(card).toBeVisible()
  await expect(card.locator('.ndjc-apk-dish-fav')).toHaveCount(0)
  await expect(other.getByText('Pick', { exact: true })).toHaveCount(0)
  const pick = card.getByText('Pick', { exact: true })
  await expect(pick.locator('..')).toHaveCSS('background-color', 'rgb(228, 232, 255)')
  await expect(pick).toHaveCSS('color', 'rgb(67, 85, 197)')
  await expect(pick).toHaveCSS('font-weight', '600')
  await card.click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const heart = card.locator('.ndjc-apk-dish-fav')
  await expect(heart).toBeVisible()
  await expect(heart).toHaveCSS('color', 'rgb(89, 107, 219)')
  await expect(heart.locator('..')).toHaveCSS('border-radius', '50%')
  await expect(heart.locator('..')).toHaveCSS('width', '30px')
  await expect(other.locator('.ndjc-apk-dish-fav')).toHaveCount(0)
})

test('Items 的 Pick 与 Home 使用相同颜色', async ({ context, page }) => {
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
