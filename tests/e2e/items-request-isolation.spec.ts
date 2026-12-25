import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Items ignores an older category response and clears selection on filter change', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.locator('article').filter({ hasText: 'Test Haircut' }).getByRole('button', { name: 'Select' }).click()
  await expect(page.getByRole('button', { name: 'Delete 1' })).toBeVisible()
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.p_category_name === 'Hair') {
      intercepted = true
      await hold
    }
    await route.fallback()
  })
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await expect.poll(() => intercepted).toBe(true)
  await expect(page.getByRole('button', { name: 'Delete 0' })).toBeDisabled()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  const late = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') && r.request().postDataJSON()?.p_category_name === 'Hair')
  release()
  await late
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
})

test('Items keeps matching cached results on a failed query and can retry', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  let fail = true
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().method() === 'POST' && fail) {
      fail = false
      return route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"Unavailable"}' })
    }
    await route.fallback()
  })
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Unable to load merchant items. Please retry.')).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('Items ignores a delayed next page after changing category', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  for (let i = 0; i < 25; i++) f.data.dishes.push({
    id: 'page-' + i, store_id: fixtureStore, name: 'Paged ' + i, price: i + 1,
    category_id: 'cat-hair', hidden: false, created_at: '2026-02-' + String(i + 1).padStart(2, '0')
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.p_offset > 0) {
      intercepted = true
      await hold
    }
    await route.fallback()
  })
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  if (!intercepted) await page.keyboard.press('Enter')
  await expect.poll(() => intercepted).toBe(true)
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  const late = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') && r.request().postDataJSON()?.p_offset > 0)
  release()
  await late
  await expect(page.locator('article')).toHaveCount(1)
})
