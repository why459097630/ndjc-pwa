import { test, expect, type Page } from '@playwright/test'
import { fixtureStore, fixtureOrigin } from './cloud-fixture'
import { installBusinessFixture, signIn, type Row } from './business-fixture'
import { buildNdjcChatPayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

function seedAnnouncements(data: Record<string, Row[]>) {
  const template = data.announcements.find(row => row.id === 'ann-test')!
  data.announcements = Array.from({ length: 46 }, (_, i) => ({
    ...template, id: 'audit-ann-' + i, body: 'Audit update ' + i,
    updated_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
    created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
    status: i === 0 ? 'draft' : 'published'
  }))
}
async function openUpdates(page: Page) {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
}
async function more(page: Page) {
  await page.getByRole('button', { name: 'Load more' }).focus()
  await page.keyboard.press('Enter')
}

test('public announcements restore expanded pages, refresh changes and retain cache on failure', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedAnnouncements(f.data)
  await page.goto('/pwa/' + fixtureStore)
  const nav = page.getByRole('navigation', { name: 'Showcase navigation' })
  await openUpdates(page)
  const rows = page.getByText(/^Audit update \d+$/)
  await expect(rows).toHaveCount(10)
  await more(page)
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(20)
  await nav.getByRole('button', { name: 'Store' }).click()
  const release = f.holdQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published')
  const before = f.requests.length
  try {
    await openUpdates(page)
    await expect.poll(() => f.requests.slice(before).some(r => r.path === '/rest/v1/announcements' &&
      r.query.includes('status=eq.published'))).toBeTruthy()
    await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(20)
    f.data.announcements.find(r => r.id === 'audit-ann-40')!.body = 'Changed audit update'
    f.data.announcements = f.data.announcements.filter(r => r.id !== 'audit-ann-41')
  } finally { release() }
  await expect(page.getByText('Changed audit update', { exact: true })).toBeVisible()
  await expect(page.getByText('Audit update 41', { exact: true })).toHaveCount(0)
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(19)
  await nav.getByRole('button', { name: 'Store' }).click()
  f.failQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published')
  await openUpdates(page)
  await expect(page.getByText('Changed audit update', { exact: true })).toBeVisible()
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(19)
})

test('merchant draft pages restore separately from public updates', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedAnnouncements(f.data)
  for (const row of f.data.announcements) row.status = Number(String(row.id).split('-').pop()) >= 40 ? 'published' : 'draft'
  await page.goto('/pwa/' + fixtureStore)
  await openUpdates(page)
  await expect(page.getByText('Audit update 45', { exact: true })).toBeVisible()
  await expect(page.getByText('Audit update 30', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
  const rows = page.getByText(/^Audit update \d+$/)
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(10)
  await more(page)
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(30)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const release = f.holdQueryNext('GET', '/rest/v1/announcements', 'offset', '0')
  const before = f.requests.length
  try {
    await page.getByRole('button', { name: /^Announcements/ }).click()
    await expect.poll(() => f.requests.slice(before).some(r => r.path === '/rest/v1/announcements' &&
      r.query.includes('offset=0') && !r.query.includes('status=eq.published'))).toBeTruthy()
    await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(30)
  } finally { release() }
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(30)
})

test('chat gallery restores cloud pages using message offsets even for multiple images', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const thread = { store_id: fixtureStore, conversation_id: 'media-audit', client_id: 'media-client',
    customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  f.data.chat_conversations.push(thread)
  f.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: 'Photos' })
  for (let i = 0; i < 45; i++) {
    const urls = [0, 1].map(n => fixtureOrigin + '/fixture-image.png?photo=' + i + '-' + n)
    f.data.chat_messages.push({ ...thread, id: 'photo-' + i, role: 'client', direction: 'inbound',
      text: buildNdjcChatPayload({ rawBody: '', imageUris: urls }), plain_text: '', image_urls: urls, has_images: true,
      time_ms: 1796119200000 + i, created_at: '2026-12-01T10:00:00Z' })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
  async function gallery() {
    await page.getByRole('button', { name: 'Attachments' }).click()
    await page.getByRole('button', { name: 'View photos' }).click()
  }
  await gallery()
  const tiles = page.locator('.ndjc-chat-media-gallery-tile')
  await expect(tiles).toHaveCount(80)
  await more(page)
  await expect(tiles).toHaveCount(90)
  expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_chat_media_page' &&
    (r.body as any)?.p_offset === 40)).toBeTruthy()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_chat_media_page')
  const before = f.requests.length
  try {
    await gallery()
    await expect.poll(() => f.requests.slice(before).some(r => r.path === '/rest/v1/rpc/ndjc_chat_media_page')).toBeTruthy()
    await expect(tiles).toHaveCount(90)
    f.data.chat_messages = f.data.chat_messages.filter(r => r.id !== 'photo-42')
  } finally { release() }
  await expect(tiles).toHaveCount(88)
})

test('an older pushed announcement remains focused across list refresh and is removed when deleted', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedAnnouncements(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await openUpdates(page)
  await expect(page.getByText('Audit update 45', { exact: true })).toBeVisible()
  await page.evaluate(store => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'NDJC_PUSH_ROUTE', payload: { store_id: store, push_type: 'announcement',
      announcement_id: 'audit-ann-1', open_as: 'client', push_route_source: 'notification_click' } }
  })), fixtureStore)
  await expect(page.getByText('Audit update 1', { exact: true })).toBeVisible()
  f.data.announcements.find(row => row.id === 'audit-ann-1')!.body = 'Updated pushed audit'
  const notify = () => page.evaluate(store => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'NDJC_NOTIFICATION_RECEIVED', store_id: store, push_type: 'announcement' }
  })), fixtureStore)
  await notify()
  await expect(page.getByText('Updated pushed audit', { exact: true })).toBeVisible()
  f.data.announcements = f.data.announcements.filter(row => row.id !== 'audit-ann-1')
  await notify()
  await expect(page.getByText('Announcement unavailable', { exact: true })).toBeVisible()
})

for (const hasOlderDraft of [true, false]) {
  test('merchant announcements ' + (hasOlderDraft ? 'find an older draft after published pages' : 'show empty state after all pages'), async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    const template = f.data.announcements.find(row => row.id === 'ann-test')!
    f.data.announcements = Array.from({ length: 26 }, (_, i) => ({
      ...template, id: 'older-draft-' + i, title: 'Older announcement ' + i, body: 'Older announcement ' + i,
      status: hasOlderDraft && i === 25 ? 'draft' : 'published',
      updated_at: new Date(Date.UTC(2026, 0, 31 - i)).toISOString()
    }))
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Announcements/ }).click()
    await expect(page.getByText('No drafts in loaded announcements')).toBeVisible()
    await page.getByRole('button', { name: 'Load more' }).click()
    if (hasOlderDraft) {
      await expect(page.getByText('Older announcement 25', { exact: true })).toBeVisible()
    } else {
      await expect(page.getByText('No drafts yet')).toBeVisible()
    }
    expect(f.requests.some(r => r.path === '/rest/v1/announcements' &&
      new URLSearchParams(r.query).get('offset') === '20' && !new URLSearchParams(r.query).has('status'))).toBeTruthy()
  })
}
