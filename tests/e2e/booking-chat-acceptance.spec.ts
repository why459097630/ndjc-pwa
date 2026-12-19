import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, otherStore } from './business-fixture'
import { SHOWCASE_PAGE_SIZE } from '../../src/features/feature-showcase-web/showcaseCloudConfig'

test('商家会话跨页搜索及返回保留列表 @THREADS-01 @THREADS-02 @THREADS-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  for (let i = 1; i <= 35; i++) {
    const row = { store_id: fixtureStore, conversation_id: 'conversation-' + i, client_id: 'client-' + i,
      customer_seq: i, merchant_alias: 'Customer ' + String(i).padStart(2, '0'), display_name: 'Customer ' + String(i).padStart(2, '0'),
      last_preview: 'Preview ' + i, last_message_at: new Date(Date.UTC(2026, 0, i)).toISOString(),
      updated_at: new Date(Date.UTC(2026, 0, i)).toISOString() }
    f.data.chat_thread_summaries.push(row)
    f.data.chat_conversations.push(row)
  }
  f.data.chat_thread_summaries.push({ store_id: otherStore, conversation_id: 'private-other',
    display_name: 'Other private customer', last_preview: 'Other private message' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await expect(page.getByText('Customer 35', { exact: true })).toBeVisible()
  await expect(page.getByText('Other private customer')).toHaveCount(0)
  await page.locator('.ndjc-merchant-chat-list-scroll').evaluate(element => {
    element.scrollTop = element.scrollHeight
  })
  await expect(page.getByText('Customer 01', { exact: true })).toBeVisible()
  await page.getByText('Customer 01', { exact: true }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByText('Customer 01', { exact: true })).toBeVisible()
  const names = await page.locator('.ndjc-merchant-chat-list-items').getByText(/^Customer \d\d$/).allTextContents()
  expect(names.length).toBe(35)
  expect(new Set(names).size).toBe(names.length)
  const search = page.getByPlaceholder('Search customers')
  await search.fill('Customer 01')
  await expect(page.getByText('Customer 01', { exact: true })).toBeVisible()
  await expect(page.getByText('Customer 35', { exact: true })).toHaveCount(0)

  expect(f.requests.some(r => r.path === '/rest/v1/chat_thread_summaries' &&
    new URLSearchParams(r.query).get('offset') === String(SHOWCASE_PAGE_SIZE.chatThreads))).toBeTruthy()
})

test('预约设置拒绝结束早于开始且不保存 @BOOKSET-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByRole('button', { name: /^End / }).click()
  await page.getByRole('button', { name: '08:00', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('End time must be after start time.', { exact: true })).toBeVisible()
  expect(f.data.appointment_settings).toHaveLength(0)
})

test('预约设置保存新的营业结束时间 @BOOKSET-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByRole('button', { name: /^End / }).click()
  await page.getByRole('button', { name: '16:00', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => f.data.appointment_settings.find(row => row.store_id === fixtureStore)?.available_end_time).toBe('16:00')
})
