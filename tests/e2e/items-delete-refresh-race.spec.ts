import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('a delayed cached Items search cannot restore a deleted item', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const search = page.getByPlaceholder('Search by item name')
  const initial = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') &&
    r.request().postDataJSON()?.p_search === 'Test Haircut')
  await search.fill('Test Haircut')
  await (await initial).finished()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await search.fill('Test Facial')
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.p_search === 'Test Haircut') {
      const rows = structuredClone(f.data.dishes.filter(r => r.name === 'Test Haircut'))
      intercepted = true
      await hold
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows),
        headers: { 'access-control-allow-origin': '*' } })
    }
    await route.fallback()
  })
  try {
    await search.fill('Test Haircut')
    await expect.poll(() => intercepted).toBeTruthy()
    await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
    await page.locator('article').filter({ hasText: 'Test Haircut' }).getByRole('button', { name: 'Select' }).click()
    await page.getByRole('button', { name: 'Delete 1' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
    await expect.poll(() => f.data.dishes.some(r => r.id === 'dish-hair')).toBeFalsy()
    await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
    const response = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') &&
      r.request().postDataJSON()?.p_search === 'Test Haircut')
    release()
    await (await response).finished()
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Delete 0' })).toBeDisabled()
    await search.fill('Test Facial')
    await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
    const refreshed = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') &&
      r.request().postDataJSON()?.p_search === 'Test Haircut')
    await search.fill('Test Haircut')
    await (await refreshed).finished()
    await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  } finally { release() }
})
