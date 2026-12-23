import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('startup diagnostics are opt-in and report only phase timings', async ({ context, page }) => {
  await installBusinessFixture(context)
  const base = '/pwa/' + fixtureStore
  await page.goto(base)
  await expect(page.getByRole('button', { name: 'Startup diagnostics' })).toHaveCount(0)
  await page.goto(base + '?ndjc_boot_debug=1')
  await page.getByRole('button', { name: 'Startup diagnostics' }).click()
  const report = page.getByRole('textbox', { name: 'Startup timing report' })
  await expect(report).toHaveValue(/html-parsed:/)
  await expect(report).toHaveValue(/react-ready:/)
  await expect(report).toHaveValue(/controls-ready:/)
  await expect(report).toHaveValue(/home-cloud-finished:/)
  const text = await report.inputValue()
  expect(text).not.toContain(fixtureStore)
  expect(text).not.toContain('http')
})
