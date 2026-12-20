import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Saved items synchronize across tabs without overwriting each other', async ({ context, page }) => {
  await installBusinessFixture(context)
  const other = await context.newPage()
  await page.goto('/pwa/' + fixtureStore)
  await other.goto('/pwa/' + fixtureStore)
  await other.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()

  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await expect(other.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.goBack()
  await page.getByText('Test Facial', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await expect(other.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(other.getByText('Test Haircut', { exact: true })).toBeVisible()

  await other.getByText('Test Haircut', { exact: true }).click()
  await other.getByRole('button', { name: 'Remove from favorites' }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_favorite_ids')))
    .not.toContain('dish-hair')
  await page.goBack()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
})

test('A remote product edit preserves the cloud version and the local draft', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toBeVisible()
  await page.locator('article').filter({ hasText: 'Test Haircut' }).getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByPlaceholder('Item name', { exact: true })).toHaveValue('Test Haircut')
  const dish = fixture.data.dishes.find(r => r.id === 'dish-hair')!
  // Simulate another device committing after this editor was opened.
  Object.assign(dish, { name: 'Remote device name', updated_at: Number(dish.updated_at || 0) + 1 })
  await page.getByPlaceholder('Item name', { exact: true }).fill('Local device name')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(/changed on another device/i).first()).toBeVisible()
  await expect(page.getByPlaceholder('Item name', { exact: true })).toHaveValue('Local device name')
  expect(dish.name).toBe('Remote device name')
})
