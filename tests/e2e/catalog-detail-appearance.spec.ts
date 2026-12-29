import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('商品详情突出预约并保持收藏和标题配色', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.find(dish => dish.id === 'dish-hair')!.description = 'Short description'
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  const book = page.getByRole('button', { name: 'Book appointment' })
  await expect(book).toHaveCSS('background-color', 'rgb(89, 107, 219)')
  await expect(book).toHaveCSS('color', 'rgb(255, 255, 255)')
  const save = page.getByRole('button', { name: 'Add to favorites' })
  await expect(save).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await save.click()
  await expect(page.getByRole('button', { name: 'Remove from favorites' }).locator('svg'))
    .toHaveCSS('color', 'rgb(89, 107, 219)')
  for (const label of ['Description', 'Category']) {
    await expect(page.getByRole('heading', { name: label, exact: true })).toHaveCSS('color', 'rgb(51, 65, 85)')
  }
  for (const label of ['Back', 'Home']) {
    await expect(page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: label }).locator('span'))
      .toHaveCSS('background-color', 'rgba(255, 255, 255, 0.92)')
  }
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
  await book.click()
  await expect(page.getByText('Date', { exact: true }).first()).toBeVisible()
})

test('长商品描述可以展开和收起', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.find(dish => dish.id === 'dish-hair')!.description = Array(12).fill('Long description line').join('\n')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('button', { name: 'Show less' })).toBeVisible()
  await page.getByRole('button', { name: 'Show less' }).click()
  await expect(page.getByRole('button', { name: 'Show more' })).toBeVisible()
})
