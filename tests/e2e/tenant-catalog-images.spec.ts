import { test, expect } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('公开商品使用签名图片，隐藏商品只在商家编辑中显示', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const publicPath = fixtureStore + '/items/public.jpg'
  const hiddenPath = fixtureStore + '/items/hidden.jpg'
  const publicUrl = fixtureOrigin + '/storage/v1/object/public/dish-images/' + publicPath
  const hiddenUrl = fixtureOrigin + '/storage/v1/object/public/dish-images/' + hiddenPath
  fixture.data.dishes.find(row => row.id === 'dish-hair')!.image_url = publicUrl
  fixture.data.dishes.find(row => row.id === 'dish-hidden')!.image_url = hiddenUrl
  const loadedImage = (path: string) => page.locator('img').evaluateAll((images, suffix) =>
    images.some(img => img.src.includes(suffix) && img.naturalWidth > 0),
  '/object/sign/dish-images/' + path)

  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await expect.poll(() => loadedImage(publicPath)).toBe(true)
  await expect(page.getByText('Hidden Service', { exact: true })).toHaveCount(0)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect.poll(() => loadedImage(publicPath)).toBe(true)

  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Hidden Service/ }).first().click()
  await expect(page.getByPlaceholder('Item name')).toHaveValue('Hidden Service')
  await expect.poll(() => loadedImage(hiddenPath)).toBe(true)
  expect(fixture.data.dishes.find(row => row.id === 'dish-hidden')?.image_url).toBe(hiddenUrl)
})
