import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('页面标题、正文和控件统一使用 Geist Sans', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const title = page.getByRole('heading', { name: 'Booking settings', exact: true })
  await expect(title).toBeVisible()
  await expect(title).toHaveCSS('font-family', /GeistSans/i)
  await expect(title).toHaveCSS('font-weight', '800')
  await expect(title).toHaveCSS('color', 'rgb(15, 23, 42)')
  await expect(page.locator('.ndjc-unified-background').first()).toHaveCSS('background-color', 'rgb(241, 245, 249)')
  await expect(title).toHaveCSS('font-size', '30px')
  await expect(title).toHaveCSS('line-height', '36px')
  expect(await title.evaluate(el => parseFloat(getComputedStyle(el).letterSpacing) || 0)).toBe(0)
  const titleFont = await title.evaluate(el => getComputedStyle(el).fontFamily)
  const bodyFont = await page.getByText('Manage online booking rules, availability, and deposits.').evaluate(el => getComputedStyle(el).fontFamily)
  expect(bodyFont).toBe(titleFont)
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCSS('font-family', /GeistSans/i)
  await expect(page.getByRole('button', { name: 'Store break' })).toHaveCSS('font-family', /GeistSans/i)
})

test('预约设置按业务分组并保留开关与统一保存', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const groups = ['General', 'Availability', 'Booking rules', 'Reminders', 'Booking deposits']
  for (const title of groups) {
    const heading = page.getByRole('heading', { name: title, exact: true })
    await expect(heading).toBeVisible()
    await expect(heading).toHaveCSS('font-size', '18px')
    await expect(heading).toHaveCSS('font-weight', '700')
    await expect(heading).toHaveCSS('line-height', '24px')
  }
  const save = page.getByRole('button', { name: 'Save settings' })
  await expect(save).toHaveCSS('font-size', '14px')
  await expect(save).toHaveCSS('font-weight', '600')
  await expect(save).toHaveCSS('line-height', '20px')
  const positions = await Promise.all(groups.map(title => page.getByRole('heading', { name: title, exact: true }).evaluate(el => el.getBoundingClientRect().top)))
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
  const toggle = page.getByRole('button', { name: 'Store break', exact: true })
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Break starts' })).toBeVisible()
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Break starts' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeEnabled()
})
