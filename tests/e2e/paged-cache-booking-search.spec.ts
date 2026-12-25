import { test, expect, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, type Row } from './business-fixture'

function seedBookings(data: Record<string, Row[]>) {
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  for (let i = 0; i < 45; i++) data.appointment_requests.push({
    id: 'window-booking-' + i, store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Window booking ' + i,
    customer_name: 'Guest ' + i, customer_contact: 'guest@example.test',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'pending',
    created_at: new Date(Date.now() + i * 1000).toISOString(), updated_at: new Date().toISOString()
  })
}

async function more(page: Page) {
  const button = page.getByRole('button', { name: 'Load more' })
  await button.focus()
  await page.keyboard.press('Enter')
}

for (const role of ['customer', 'merchant'] as const) {
  test(role + ' bookings preserve expanded window on notification and refresh failure', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    seedBookings(f.data)
    await page.goto('/pwa/' + fixtureStore)
    if (role === 'merchant') {
      await signIn(page)
      const entry = page.getByRole('button', { name: /^Appointments/ })
      const listTab = page.getByRole('tab', { name: 'List', exact: true })
      await expect(async () => {
        if (await entry.isVisible()) await entry.click()
        await expect(listTab).toBeVisible({ timeout: 3000 })
      }).toPass({ timeout: 15000 })
      await listTab.click()
    } else {
      await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    }
    const list = page.locator(role === 'merchant' ? '.ndjc-admin-appointments-list-items' : '.ndjc-bookings-list-items')
    const rows = list.getByText(/^Window booking \d+$/)
    const size = role === 'merchant' ? 20 : 10
    const path = '/rest/v1/rpc/ndjc_' + (role === 'merchant' ? 'merchant_' : '') + 'appointment_list_page'
    await expect.poll(() => rows.count()).toBe(size)
    await more(page)
    await expect.poll(() => rows.count()).toBe(size * 2)
    const release = f.holdNext('POST', path)
    const before = f.requests.length
    try {
      await page.evaluate(store => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
        data: { type: 'NDJC_NOTIFICATION_RECEIVED', store_id: store, push_type: 'booking' }
      })), fixtureStore)
      await expect.poll(() => f.requests.slice(before).some(r => r.path === path)).toBeTruthy()
      await expect.poll(() => rows.count()).toBe(size * 2)
    } finally { release() }
    await expect.poll(() => f.requests.slice(before).some(r => r.path === path && (r.body as any)?.p_offset === size)).toBeTruthy()
    await expect.poll(() => rows.count()).toBe(size * 2)
    const failed = f.requests.length
    f.failNext('POST', path)
    await page.evaluate(store => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
      data: { type: 'NDJC_NOTIFICATION_RECEIVED', store_id: store, push_type: 'booking' }
    })), fixtureStore)
    await expect.poll(() => f.requests.slice(failed).some(r => r.path === path)).toBeTruthy()
    await expect.poll(() => rows.count()).toBe(size * 2)
  })
}

test('chat search restores expanded results and cursor after changing keywords', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const thread = { store_id: fixtureStore, conversation_id: 'window-thread', client_id: 'window-client',
    customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  f.data.chat_conversations.push(thread)
  f.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: 'Window message' })
  for (let i = 0; i < 75; i++) f.data.chat_messages.push({
    ...thread, id: 'window-message-' + String(i).padStart(3, '0'), role: 'client', direction: 'inbound',
    text: 'Window message ' + i, plain_text: 'Window message ' + i, image_urls: [], has_images: false,
    time_ms: 1796119200000 + i, created_at: '2026-12-01T10:00:00Z'
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Attachments' }).click()
  await page.getByRole('button', { name: 'Search messages' }).click()
  const input = page.getByPlaceholder('Search messages')
  const rows = page.getByText(/^Window message \d+$/)
  await input.fill('Window message')
  await expect.poll(() => rows.count()).toBe(30)
  await more(page)
  await expect.poll(() => rows.count()).toBe(60)
  await input.fill('unrelated')
  await expect(rows).toHaveCount(0)
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_chat_message_search_page')
  const before = f.requests.length
  try {
    await input.fill('Window message')
    await expect.poll(() => f.requests.slice(before).some(r => r.path.includes('chat_message_search_page'))).toBeTruthy()
    await expect.poll(() => rows.count()).toBe(60)
  } finally { release() }
  await expect.poll(() => f.requests.slice(before).some(r => r.path.includes('chat_message_search_page') &&
    (r.body as any)?.p_offset === 30)).toBeTruthy()
  await more(page)
  await expect.poll(() => rows.count()).toBe(75)
})
