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
  await expect(title).toHaveCSS('letter-spacing', '-1.35px')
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
  for (const title of groups) await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  const positions = await Promise.all(groups.map(title => page.getByRole('heading', { name: title, exact: true }).evaluate(el => el.getBoundingClientRect().top)))
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
  const toggle = page.getByRole('button', { name: 'Store break', exact: true })
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Break starts' })).toBeVisible()
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Break starts' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeEnabled()
})
