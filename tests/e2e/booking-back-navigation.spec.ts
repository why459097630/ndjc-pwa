import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

for (const backMethod of ['button', 'history'] as const) {
  test('预约后退返回原商品详情：' + backMethod, async ({ context, page }) => {
    await installBusinessFixture(context)
    await page.goto('/pwa/' + fixtureStore)
    await page.getByText('Test Haircut', { exact: true }).click()
    const book = page.getByRole('button', { name: 'Book appointment' })
    await book.click()
    await expect(page.getByPlaceholder('Enter your name')).toBeVisible()

    if (backMethod === 'button') {
      await page.getByRole('button', { name: 'Back', exact: true }).click()
    } else {
      await page.evaluate(() => window.history.back())
    }

    await expect(book).toBeVisible()
    await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByRole('navigation', { name: 'Showcase navigation' })).toBeVisible()
    await expect(book).toHaveCount(0)
  })
}
