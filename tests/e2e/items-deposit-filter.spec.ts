import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('merchant Items deposit badges and filters stay correct across pages and screens', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0)
  for (let i = 0; i < 45; i++) f.data.dishes.push({
    id: 'deposit-' + i, store_id: fixtureStore, name: 'Deposit item ' + String(i).padStart(2, '0'),
    price: 20 + i, category_id: 'cat-hair', hidden: false, recommended: i % 3 === 0,
    booking_deposit_required: i % 2 === 0, booking_deposit_amount_set: i !== 4,
    created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  const first = page.locator('article').first()
  const badges = first.locator('.ndjc-item-status-badge-row')
  await expect(badges).toHaveText('PickDeposit required')
  const deposit = badges.getByText('Deposit required', { exact: true })
  await expect(deposit.locator('..')).toHaveCSS('background-color', 'rgb(227, 237, 246)')
  await expect(deposit).toHaveCSS('color', 'rgb(53, 89, 120)')
  await expect(page.getByText('Deposit off', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Deposit amount needed', { exact: true })).toBeVisible()

  const open = page.getByRole('button', { name: 'Open item filters' })
  await open.click()
  const sheet = page.getByRole('dialog', { name: 'Filter' })
  await sheet.getByRole('button', { name: 'Requires deposit' }).click()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await open.click()
  await expect(sheet.getByRole('button', { name: 'Requires deposit' })).toHaveAttribute('aria-pressed', 'false')
  await sheet.getByRole('button', { name: 'Requires deposit' }).click()
  await sheet.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('article')).toHaveCount(20)
  await expect(page.getByText('Deposit item 01', { exact: true })).toHaveCount(0)
  // Scrolling to the footer may automatically load the next page.
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus({ timeout: 3000 }).catch(() => {})
  await page.keyboard.press('Enter')
  await expect(page.locator('article')).toHaveCount(23)
  expect(f.requests.some(r => r.path.endsWith('ndjc_admin_deposit_catalog_page') &&
    (r.body as any)?.p_offset === 20)).toBeTruthy()

  await open.click()
  await sheet.getByRole('button', { name: 'Pick', exact: true }).click()
  await sheet.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('article')).toHaveCount(8)
  await open.click()
  await sheet.getByRole('button', { name: 'Clear' }).click()
  await sheet.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('article')).toHaveCount(20)
  await expect(page.getByText('Deposit item 01', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByRole('button', { name: 'Open item filters' }).click()
  await expect(sheet.getByRole('button', { name: 'Requires deposit' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Saved' }).click()
  await page.getByRole('button', { name: 'Open saved filters' }).click()
  await expect(sheet.getByRole('button', { name: 'Requires deposit' })).toHaveCount(0)
})
