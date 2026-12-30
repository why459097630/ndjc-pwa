import { test, expect, type Page } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

async function checkBulkActions(page: Page) {
  const clear = page.getByRole('button', { name: 'Clear', exact: true })
  const remove = page.getByRole('button', { name: 'Delete 0', exact: true })
  await expect(clear).toBeDisabled()
  await expect(remove).toBeDisabled()
  const checkbox = page.getByRole('button', { name: 'Select', exact: true }).first()
  await expect(checkbox).toHaveCSS('border-top-left-radius', '6px')
  await expect(checkbox).toHaveCSS('border-top-color', 'rgb(203, 213, 225)')
  await expect(checkbox).toHaveAttribute('aria-pressed', 'false')
  await checkbox.click()
  await expect(checkbox).toHaveCSS('border-top-left-radius', '6px')
  await expect(checkbox).toHaveAttribute('aria-pressed', 'true')
  await expect(checkbox).toHaveCSS('background-color', 'rgb(89, 107, 219)')
  await expect(checkbox).toHaveCSS('color', 'rgb(255, 255, 255)')
  const selectedRemove = page.getByRole('button', { name: 'Delete 1', exact: true })
  await expect(clear).toBeEnabled()
  await expect(selectedRemove).toBeEnabled()
  for (const button of [clear, selectedRemove]) {
    await expect(button).toHaveCSS('height', '44px')
    await expect(button).toHaveCSS('border-radius', '12px')
    await expect(button).toHaveCSS('box-shadow', 'none')
    await expect(button).toHaveCSS('font-weight', '600')
    await expect(button).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(button).toHaveCSS('border-color', 'rgb(220, 227, 234)')
    await expect(button).toHaveCSS('color', 'rgb(51, 65, 85)')
  }
  for (const button of [clear, selectedRemove]) {
    await button.dispatchEvent('pointerdown')
    await expect(button).toHaveCSS('background-color', 'rgb(226, 232, 240)')
    await expect(button).toHaveCSS('color', 'rgb(51, 65, 85)')
    await button.dispatchEvent('pointercancel')
  }
  await clear.click()
  await expect(remove).toBeDisabled()
  await expect(remove).toHaveCSS('background-color', 'rgb(226, 232, 240)')
  await expect(remove).toHaveCSS('color', 'rgb(148, 163, 184)')
}

test('Items 使用共用批量操作按钮', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await checkBulkActions(page)
})

test('Saved 使用共用批量操作按钮', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Add to favorites' }).click()
  await page.goBack()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await checkBulkActions(page)
})
