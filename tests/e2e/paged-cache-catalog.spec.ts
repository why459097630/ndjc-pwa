import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Home restores expanded sorted pages and clears unmatched results during a slow search', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0)
  for (let i = 0; i < 18; i++) f.data.dishes.push({
    id: 'paged-' + i, store_id: fixtureStore, name: 'Service ' + i, price: i + 1,
    category_id: 'cat-hair', hidden: false, created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  const cards = page.locator('article')
  await expect(cards).toHaveCount(8)
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(cards).toHaveCount(16)
  const sort = page.getByRole('tablist', { name: 'Sort home items' })
  await sort.getByRole('tab', { name: 'Price ↑' }).click()
  await expect(sort.getByRole('tab', { name: 'Price ↑' })).toHaveAttribute('aria-selected', 'true')
  await expect(cards).toHaveCount(8)
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_public_catalog_with_deposits')
  try {
    await sort.getByRole('tab', { name: 'Default' }).click()
    await expect(cards).toHaveCount(16)
  } finally { release() }
  await expect(cards).toHaveCount(16)
  const searchRelease = f.holdNext('POST', '/rest/v1/rpc/ndjc_public_catalog_with_deposits')
  try {
    await page.getByPlaceholder('Search by item name').fill('NoSuchAuditService')
    await expect.poll(() => f.requests.some(r => (r.body as any)?.p_search === 'NoSuchAuditService')).toBe(true)
    await expect(cards).toHaveCount(0)
  } finally { searchRelease() }
  await expect(cards).toHaveCount(0)
})

test('merchant Items clears old rows when a new filter has no cached matches', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_admin_catalog_page')
  try {
    await page.getByPlaceholder('Search by item name').fill('NoSuchAuditService')
    await expect.poll(() => f.requests.some(r => (r.body as any)?.p_search === 'NoSuchAuditService')).toBe(true)
    await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  } finally { release() }
})

test('merchant Items restores expanded sorting and its cursor after switching sort', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0)
  for (let i = 0; i < 45; i++) f.data.dishes.push({
    id: 'audit-item-' + i, store_id: fixtureStore, name: 'Audit item ' + i, price: i + 1,
    category_id: 'cat-hair', hidden: false, created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const rows = page.getByText(/^Audit item \d+$/)
  await expect(rows).toHaveCount(20)
  await page.getByRole('button', { name: 'Load more' }).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(40)
  const sort = page.getByRole('tablist', { name: 'Sort items' })
  await sort.getByRole('tab', { name: 'Price ↑' }).click()
  await expect(rows).toHaveCount(20)
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_admin_catalog_page')
  const before = f.requests.length
  try {
    await sort.getByRole('tab', { name: 'Default' }).click()
    await expect.poll(() => f.requests.slice(before).some(r => r.path === '/rest/v1/rpc/ndjc_admin_catalog_page')).toBeTruthy()
    await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(40)
  } finally { release() }
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(40)
})
