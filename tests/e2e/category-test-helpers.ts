import { expect, type Page } from '@playwright/test'

export async function openCategoryScreen(page: Page) {
  const heading = page.getByRole('heading', { name: 'Categories', exact: true })
  await expect(async () => {
    if (await heading.isVisible()) return
    await page.getByRole('button', { name: /^Categories/ }).click({ timeout: 2500 })
    await expect(heading).toBeVisible({ timeout: 2500 })
  }).toPass({ timeout: 15000 })
}
