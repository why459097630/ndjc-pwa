import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Items price order and decimal filters remain independent of Home', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0)
  for (let i = 0; i < 25; i++) f.data.dishes.push({
    id: 'price-' + i, store_id: fixtureStore, name: 'Price ' + i, price: i + 1.2,
    category_id: 'cat-hair', hidden: false, created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('tab', { name: 'High–Low' }).click()
  await expect(page.locator('article').first()).toContainText('Price 24')
  const more = page.getByRole('button', { name: 'Load more' })
  await more.click()
  await expect(page.getByText('Price 0', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open item filters' }).click()
  const dialog = page.getByRole('dialog', { name: 'Filter' })
  await dialog.getByPlaceholder('999', { exact: true }).fill('2.5')
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('Price 1', { exact: true })).toBeVisible()
  await expect(page.getByText('Price 2', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Default' })).toHaveAttribute('aria-selected', 'true')
})
