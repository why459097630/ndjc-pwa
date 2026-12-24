import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Saved sorts visible favorites by name and price with independent filters', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.push({
    id: 'dish-zinc', store_id: fixtureStore, name: 'Zinc Treatment', original_price: 15,
    category_id: 'cat-hair', hidden: false, created_at: '2026-01-03T00:00:00Z'
  })
  await page.goto('/pwa/' + fixtureStore)
  for (const name of ['Test Haircut', 'Test Facial', 'Zinc Treatment']) {
    await page.getByText(name, { exact: true }).click()
    await page.getByRole('button', { name: 'Add to favorites' }).click()
    await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible()
    await page.goBack()
  }

  const homeSort = page.getByRole('tablist', { name: 'Sort home items' })
  await homeSort.getByRole('tab', { name: 'Price ↓' }).click()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()

  const sorts = page.getByRole('tablist', { name: 'Sort saved items' })
  const titles = page.locator('.ndjc-apk-favorites-list-layer .ndjc-catalog-item-title')
  await expect(sorts.getByRole('tab')).toHaveText(['Default', 'Price ↑', 'Price ↓', 'A–Z', 'Z–A'])
  await sorts.getByRole('tab', { name: 'A–Z' }).click()
  await expect(sorts.getByRole('tab', { name: 'A–Z' })).toHaveAttribute('aria-selected', 'true')
  await expect(titles).toHaveText(['Test Facial', 'Test Haircut', 'Zinc Treatment'])
  await sorts.getByRole('tab', { name: 'Z–A' }).click()
  await expect(titles).toHaveText(['Zinc Treatment', 'Test Haircut', 'Test Facial'])
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await expect(titles).toHaveText(['Zinc Treatment', 'Test Haircut'])
  await sorts.getByRole('tab', { name: 'Price ↑' }).click()
  await expect(titles).toHaveText(['Zinc Treatment', 'Test Haircut'])
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await sorts.getByRole('tab', { name: 'Price ↓' }).click()
  await expect(titles).toHaveText(['Test Facial', 'Test Haircut', 'Zinc Treatment'])
  await sorts.getByRole('tab', { name: 'Default' }).click()
  await expect(sorts.getByRole('tab', { name: 'Default' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(homeSort.getByRole('tab', { name: 'Price ↓' })).toHaveAttribute('aria-selected', 'true')
  expect(fixture.unexpected).toEqual([])
})

test('Items and Saved sort labels fit a narrow screen', async ({ context, page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await page.goBack()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()

  async function expectLabelsFit(label: string) {
    const tabs = page.getByRole('tablist', { name: label }).getByRole('tab')
    await expect(tabs).toHaveCount(5)
    for (const tab of await tabs.all()) {
      await expect(tab).toBeVisible()
      const fits = await tab.evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const text = range.getBoundingClientRect()
        const box = el.getBoundingClientRect()
        const label = el.querySelector('span')
        return {
          text: el.textContent,
          boxWidth: box.width,
          labelWidth: label?.clientWidth,
          labelScrollWidth: label?.scrollWidth,
          fits: text.left >= box.left - 1 && text.right <= box.right + 1 &&
            (!label || label.scrollWidth <= label.clientWidth + 1)
        }
      })
      expect(fits.fits, JSON.stringify(fits)).toBeTruthy()
    }
  }

  await expectLabelsFit('Sort saved items')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expectLabelsFit('Sort items')
})
