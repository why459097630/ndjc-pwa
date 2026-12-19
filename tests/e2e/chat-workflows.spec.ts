import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openMerchantChat(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
}

function seedChat(data: Record<string, Record<string, unknown>[]>) {
  const conversation = { store_id: fixtureStore, conversation_id: 'test-conversation', client_id: 'test-client',
    customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  data.chat_conversations.push(conversation)
  data.chat_thread_summaries.push({ ...conversation, display_name: 'Customer #1', last_preview: 'Hello customer' })
  data.chat_messages.push({ ...conversation, id: 'message-one', role: 'client', direction: 'inbound', text: 'Hello customer', plain_text: 'Hello customer',
    created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
}

test('商家打开所属会话并发送消息 @THREADS-01 @CHAT-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await openMerchantChat(page)
  await expect(page.getByText('Hello customer', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Reply from merchant')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.filter((r) => r.text === 'Reply from merchant').length).toBe(1)
  await expect(page.getByText('Reply from merchant', { exact: true })).toBeVisible()
})

test('空白消息不能发送 @CHAT-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await openMerchantChat(page)
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('   ')
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
  expect(f.data.chat_messages).toHaveLength(1)
})

test('会话搜索无结果后返回保留搜索页面 @CHAT-05 @SEARCH-02 @SEARCH-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await openMerchantChat(page)
  await page.getByRole('button', { name: 'Attachments' }).click()
  await page.getByRole('button', { name: 'Search messages' }).click()
  const search = page.getByPlaceholder('Search messages')
  await search.fill('NoSuchMessage')
  await expect(page.getByText('No results found', { exact: true })).toBeVisible()
  await search.fill('Hello customer')
  await expect(page.getByText('Hello customer', { exact: true }).first()).toBeVisible()
  await page.getByText('Hello customer', { exact: true }).first().click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  await expect(page.getByText('Hello customer', { exact: true }).first()).toBeVisible()
  await page.goBack()
  await expect(search).toHaveValue('Hello customer')
  await expect(page.getByText('Hello customer', { exact: true }).first()).toBeVisible()
})
