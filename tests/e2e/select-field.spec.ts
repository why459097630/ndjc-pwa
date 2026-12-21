import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('预约下拉使用统一弹层，支持键盘、取消和选择后保存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const field = page.getByRole('combobox', { name: 'Default service duration' })
  await field.click()
  const list = page.getByRole('listbox', { name: 'Default service duration' })
  await expect(list).toBeVisible()
  await expect(list.getByRole('option', { name: '30 min' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(field).toBeFocused()
  await field.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(field).toHaveAttribute('data-value', '120')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.default_duration_minutes).toBe(120)
})
