import { test, expect, type Page } from '@playwright/test'
import { installBusinessFixture, signIn, type Row } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

function seedThreads(data: Record<string, Row[]>) {
  for (let i = 1; i <= 60; i++) {
    const name = 'Audit customer ' + String(i).padStart(2, '0')
    const row = { store_id: fixtureStore, conversation_id: 'audit-' + i, client_id: 'audit-client-' + i,
      customer_seq: i, merchant_alias: name, display_name: name, last_preview: 'Preview',
      last_message_at: new Date(Date.UTC(2026, 0, i)).toISOString() }
    data.chat_conversations.push(row)
    data.chat_thread_summaries.push(row)
    data.chat_thread_meta.push({ store_id: fixtureStore, conversation_id: row.conversation_id,
      merchant_alias: name, merchant_archived: false })
  }
}
async function openList(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
}
async function more(page: Page) {
  await page.getByRole('button', { name: 'Load more' }).focus()
  await page.keyboard.press('Enter')
}

test('Messages polling retains loaded pages and accepts a new head', async ({ context, page }) => {
  test.setTimeout(90000)
  const f = await installBusinessFixture(context)
  seedThreads(f.data)
  await openList(page)
  const rows = page.getByText(/^Audit customer \d+$/)
  await expect(rows).toHaveCount(20)
  await more(page)
  await expect(rows).toHaveCount(40)
  const before = f.requests.filter(r => r.path === '/rest/v1/chat_thread_summaries').length
  await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/chat_thread_summaries').length,
    { timeout: 40000 }).toBeGreaterThan(before)
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(40)
  const row = { ...f.data.chat_thread_summaries[0], conversation_id: 'audit-new',
    client_id: 'audit-new-client', customer_seq: 61, merchant_alias: 'Audit customer 61',
    display_name: 'Audit customer 61', last_message_at: '2027-01-01T00:00:00Z' }
  f.data.chat_thread_summaries.push(row)
  f.data.chat_conversations.push(row)
  await expect(page.getByText('Audit customer 61', { exact: true })).toBeVisible({ timeout: 40000 })
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(40)
  await expect(page.getByText('Audit customer 30', { exact: true })).toBeVisible()
})

test('returning to a merchant search restores its expanded cache while refreshing', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedThreads(f.data)
  await openList(page)
  const search = page.getByPlaceholder('Search customers')
  await search.fill('Audit customer')
  const rows = page.getByText(/^Audit customer \d+$/)
  await expect(rows).toHaveCount(20)
  await more(page)
  await expect(rows).toHaveCount(40)
  await search.fill('Audit customer 01')
  await expect(page.getByText('Audit customer 01', { exact: true })).toBeVisible()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_chat_thread_search_page')
  try {
    const before = f.requests.length
    await search.fill('Audit customer')
    await expect.poll(() => f.requests.slice(before).some(r => r.path === '/rest/v1/rpc/ndjc_chat_thread_search_page')).toBeTruthy()
    await expect(rows).toHaveCount(40)
  } finally { release() }
  await expect(rows).toHaveCount(40)
})

test('archived server rows do not truncate the visible Messages or search pages', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedThreads(f.data)
  for (const row of f.data.chat_thread_meta) {
    if (Number(String(row.conversation_id).split('-').pop()) >= 36) {
      row.merchant_archived = true
      row.merchant_archived_at_ms = 0
    }
  }
  await openList(page)
  await expect(page.getByText('Audit customer 35', { exact: true })).toBeVisible()
  await expect(page.getByText('Audit customer 60', { exact: true })).toHaveCount(0)
  expect(f.requests.some(r => r.path === '/rest/v1/chat_thread_summaries' && r.query.includes('offset=20'))).toBeTruthy()
  await more(page)
  await expect(page.getByText('Audit customer 01', { exact: true })).toBeVisible()
  const search = page.getByPlaceholder('Search customers')
  await search.fill('Audit customer')
  await expect(page.getByText('Audit customer 35', { exact: true })).toBeVisible()
  await expect(page.getByText('Audit customer 60', { exact: true })).toHaveCount(0)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_chat_thread_search_page' &&
    (r.body as any)?.p_offset === 20)).toBeTruthy()
  await more(page)
  await expect(page.getByText('Audit customer 01', { exact: true })).toBeVisible()
})
