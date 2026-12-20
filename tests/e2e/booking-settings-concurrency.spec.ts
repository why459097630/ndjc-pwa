import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('两台商家设备编辑员工时保留冲突草稿', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const other = await browser.newContext()
  await installBusinessFixture(other, { sharedData: f.data })
  const second = await other.newPage()
  try {
    await page.goto('/pwa/' + fixtureStore); await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: 'Add employee' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Original')
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => f.data.store_employees.length).toBe(1)
    await second.goto('http://127.0.0.1:3100/pwa/' + fixtureStore); await signIn(second)
    await second.getByRole('button', { name: /^Employees/ }).click()
    await second.getByRole('button', { name: /Original/ }).click()
    await expect(second.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Original')
    await page.goto('/pwa/' + fixtureStore); await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: /Original/ }).click()
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Original')
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('First edit')
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => f.data.store_employees[0].name).toBe('First edit')
    await second.getByRole('textbox', { name: 'Name', exact: true }).fill('Second edit')
    await second.getByRole('button', { name: 'Save employee' }).click()
    await expect(second.getByText(/Employee changed on another device/)).toBeVisible()
    await expect(second.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Second edit')
    expect(f.data.store_employees[0].name).toBe('First edit')
    await second.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(second.getByRole('dialog')).toBeVisible()
    await second.getByRole('button', { name: 'Stay', exact: true }).click()
  } finally { await other.close() }
})
