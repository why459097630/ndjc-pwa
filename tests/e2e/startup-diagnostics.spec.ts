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

test('installed-style launch keeps diagnostics on this device without a URL flag', async ({ context, page }) => {
  await installBusinessFixture(context)
  const base = '/pwa/' + fixtureStore
  const openStore = async () => {
    await page.getByRole('navigation', { name: 'Showcase navigation' })
      .getByRole('button', { name: 'Store' }).click()
  }
  await page.goto(base)
  await openStore()
  const toggle = page.getByRole('main').getByRole('button', { name: 'Startup diagnostics' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary', { name: 'Startup diagnostics' })).toBeVisible()

  // A fresh navigation to the normal start URL models reopening the installed app.
  await page.goto(base)
  await page.getByRole('complementary', { name: 'Startup diagnostics' })
    .getByRole('button', { name: 'Startup diagnostics' }).click()
  const report = page.getByRole('textbox', { name: 'Startup timing report' })
  await expect(report).toHaveValue(/html-parsed:/)
  await expect(report).toHaveValue(/react-ready:/)
  await expect(page.getByRole('button', { name: 'Copy report' })).toBeVisible()
  expect(await report.inputValue()).not.toContain(fixtureStore)

  await page.getByRole('complementary', { name: 'Startup diagnostics' })
    .getByRole('button', { name: 'Startup diagnostics' }).click()
  await openStore()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await page.goto(base)
  await expect(page.getByRole('complementary', { name: 'Startup diagnostics' })).toHaveCount(0)
})

test('startup diagnostics capture delayed Next scripts before React mounts', async ({ context, page }) => {
  await installBusinessFixture(context)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/_next/static/**', async route => {
    if (route.request().resourceType() === 'script') await gate
    await route.continue()
  })
  try {
    await page.goto('/pwa/' + fixtureStore + '?ndjc_boot_debug=1', { waitUntil: 'commit' })
    await page.waitForFunction(() => Boolean((window as Window & { __ndjcBootEarly?: unknown }).__ndjcBootEarly))
    const before = await page.evaluate(() => performance.getEntriesByName('ndjc.boot.shell-hydrated').length)
    expect(before).toBe(0)
  } finally {
    release()
  }
  await page.getByRole('button', { name: 'Startup diagnostics' }).click()
  const report = page.getByRole('textbox', { name: 'Startup timing report' })
  await expect(report).toHaveValue(/Early html-script:/)
  await expect(report).toHaveValue(/composition-module-evaluated:/)
  await expect(report).toHaveValue(/Next JS resources: [1-9]/)
  expect(await report.inputValue()).not.toContain(fixtureStore)
})
