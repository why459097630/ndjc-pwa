import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('预约设置保存按钮使用通用主操作样式', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const save = page.getByRole('button', { name: 'Save settings', exact: true })
  await expect(save).toBeVisible()
  await expect(save).toHaveCSS('height', '44px')
  await expect(save).toHaveCSS('border-radius', '12px')
  await expect(save).toHaveCSS('box-shadow', 'none')
  await expect(save).toHaveCSS('font-size', '14px')
  await expect(save).toHaveCSS('font-weight', '600')
  await expect(save).toHaveCSS('background-image', /linear-gradient/)
  await save.dispatchEvent('pointerdown')
  await expect(save).toHaveCSS('filter', 'brightness(0.94)')
  await save.dispatchEvent('pointercancel')
  await expect(save).toHaveCSS('filter', 'none')
})
