import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('员工保存失败后保留输入并可重试 @EMP-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Add employee' }).click()
  const name = page.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Test Employee')
  f.failNext('POST', '/rest/v1/store_employees')
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => f.requests.filter((r) => r.method === 'POST' && r.path === '/rest/v1/store_employees').length).toBe(1)
  await expect(name).toHaveValue('Test Employee')
  expect(f.data.store_employees).toHaveLength(0)
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => f.data.store_employees.filter((r) => r.name === 'Test Employee').length).toBe(1)
  await expect(page.getByText('Test Employee', { exact: true })).toBeVisible()
})
