import { test, expect, type Locator } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function expectSecondary(button: Locator) {
  await expect(button).toHaveCSS('height', '44px')
  await expect(button).toHaveCSS('border-radius', '12px')
  await expect(button).toHaveCSS('font-size', '14px')
  await expect(button).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(button).toHaveCSS('border-color', 'rgb(220, 227, 234)')
  await expect(button).toHaveCSS('color', 'rgb(51, 65, 85)')
}

test('分类管理区分主操作与次操作', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Categories/ }).click()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  for (const name of ['Rename', 'Delete', 'Move up']) {
    await expectSecondary(page.getByRole('button', { name, exact: true }))
  }
  await expect(page.getByRole('button', { name: 'Move down' })).toBeDisabled()
  const add = page.getByRole('button', { name: 'Add category' })
  await page.getByPlaceholder('Enter category name').fill('Massage')
  await expect(add).toHaveCSS('background-image', /linear-gradient/)
  const up = page.getByRole('button', { name: 'Move up' })
  await up.focus()
  await page.keyboard.down('Space')
  await expect(up).toHaveCSS('background-color', 'rgb(226, 232, 240)')
  await page.keyboard.up('Space')
  await expect.poll(() => up.isDisabled()).toBeTruthy()
})

test('公告编辑与批量操作使用对应按钮样式', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
  await expectSecondary(page.getByRole('button', { name: 'New', exact: true }))
  await page.getByRole('button', { name: 'New', exact: true }).click()
  const saveDraft = page.getByRole('button', { name: 'Save draft' })
  await expect(saveDraft).toBeDisabled()
  await expect(saveDraft).toHaveCSS('height', '44px')
  await expect(saveDraft).toHaveCSS('background-color', 'rgb(226, 232, 240)')
  await expectSecondary(page.getByRole('button', { name: 'Collapse' }))
  await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeDisabled()
})
