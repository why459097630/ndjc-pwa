import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Items name sorting uses the complete filtered catalog and keeps Home independent', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.dishes.splice(0)
  for (let i = 0; i < 25; i++) {
    fixture.data.dishes.push({
      id: 'sort-' + i,
      store_id: fixtureStore,
      name: 'Item ' + String(i).padStart(2, '0'),
      price: i + 1,
      category_id: 'cat-hair',
      hidden: false,
      created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
    })
  }
  fixture.data.dishes.push({
    id: 'care-sort', store_id: fixtureStore, name: 'Care only', price: 50,
    category_id: 'cat-care', hidden: false, created_at: '2026-02-01T00:00:00Z'
  })

  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const sorts = page.getByRole('tablist', { name: 'Sort items' })
  await expect(sorts.getByRole('tab')).toHaveText(['Default', 'Price ↑', 'Price ↓', 'A–Z', 'Z–A'])
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  const ascending = page.waitForRequest(r => r.url().includes('ndjc_admin_catalog_page') &&
    r.method() === 'POST' && r.postDataJSON()?.p_sort === 'NameAsc')
  await sorts.getByRole('tab', { name: 'A–Z' }).click()
  await ascending
  await expect(sorts.getByRole('tab', { name: 'A–Z' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('article').first()).toContainText('Item 00')
  await sorts.getByRole('tab', { name: 'Z–A' }).click()
  await expect(page.locator('article').first()).toContainText('Item 24')
  const more = page.getByRole('button', { name: 'Load more' })
  if (await page.locator('article').count() < 25) {
    await more.click({ timeout: 3000 }).catch(() => {})
  }
  await expect(page.locator('article')).toHaveCount(25)
  await expect(page.locator('article').last()).toContainText('Item 00')
  expect(fixture.requests.some(r => r.path.endsWith('ndjc_admin_catalog_page') &&
    (r.body as any)?.p_sort === 'NameDesc' && (r.body as any)?.p_offset === 20)).toBeTruthy()

  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('tablist', { name: 'Sort home items' })
    .getByRole('tab', { name: 'Default' })).toHaveAttribute('aria-selected', 'true')
})

test('Items ignores an older name-sort response after switching direction', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.p_sort === 'NameAsc') {
      intercepted = true
      await hold
    }
    await route.fallback()
  })
  const sorts = page.getByRole('tablist', { name: 'Sort items' })
  await sorts.getByRole('tab', { name: 'A–Z' }).click()
  await expect.poll(() => intercepted).toBe(true)
  await sorts.getByRole('tab', { name: 'Z–A' }).click()
  await expect(page.locator('article').first()).toContainText('Test Haircut')
  const late = page.waitForResponse(r => r.url().includes('ndjc_admin_catalog_page') &&
    r.request().postDataJSON()?.p_sort === 'NameAsc')
  release()
  await late
  await expect(sorts.getByRole('tab', { name: 'Z–A' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('article').first()).toContainText('Test Haircut')
})
