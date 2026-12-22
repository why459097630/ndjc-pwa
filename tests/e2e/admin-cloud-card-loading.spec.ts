import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('云端状态加载期间 Admin 卡片常显且不显示套餐', async ({ context, page }) => {
  await installBusinessFixture(context)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/rest/v1/stores?*', async route => {
    if (route.request().method() === 'GET') await gate
    await route.fallback()
  })
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    const card = page.getByRole('button', { name: 'Cloud status and renewal' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('Loading…')
    await expect(card).not.toContainText(/Standard plan/i)
  } finally { release() }
  const card = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(card).toContainText('Cloud Active')
  await expect(card).not.toContainText(/Standard plan/i)
  await card.click()
  await expect(page.getByText('Cloud renewal', { exact: true })).toBeVisible()
})

test('云端状态获取失败时仍显示卡片', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.route('**/rest/v1/stores?*', route => route.request().method() === 'GET'
    ? route.fulfill({ status: 503, json: { message: 'Unavailable' } })
    : route.fallback())
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const card = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(card).toContainText('Unavailable')
  await expect(card).not.toContainText(/Standard plan/i)
})
