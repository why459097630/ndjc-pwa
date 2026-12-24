import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('Admin 与续费页使用相同的云端状态和剩余天数', async ({ context, page }) => {
  const now = Date.now()
  await page.clock.setFixedTime(new Date(now))
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], {
    service_status: 'active', is_write_allowed: true,
    service_end_at: new Date(now + 11.5 * 86400000).toISOString(),
    delete_at: new Date(now + 25.5 * 86400000).toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const admin = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(admin).toContainText('12 days left')
  await expect(admin).toContainText('Cloud Active')
  const expiry = await admin.getByText('Current expiry', { exact: true }).locator('..').textContent()
  await admin.click()
  const renewal = page.getByRole('region', { name: 'Cloud status', exact: true })
  await expect(renewal).toContainText('12 days left')
  await expect(renewal).toContainText('Cloud Active')
  await expect(renewal.getByText('Current expiry', { exact: true }).locator('..')).toHaveText(expiry || '')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(admin).toContainText('12 days left')
})
