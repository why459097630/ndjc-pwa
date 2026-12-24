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

test('会话重命名后刷新仍显示别名 @THREADS-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByRole('button', { name: /Customer #1/ }).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Regular customer')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Regular customer', { exact: true })).toBeVisible()
  await page.getByText('Regular customer', { exact: true }).click()
  await expect(page.getByText('Hello customer', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByText('Regular customer', { exact: true })).toBeVisible()
  f.data.chat_messages.push({ ...f.data.chat_messages[0], id: 'message-new', text: 'New customer message',
    plain_text: 'New customer message', created_at: '2026-12-02T10:00:00Z', time_ms: 1796205600000 })
  f.data.chat_thread_summaries[0].last_preview = 'New customer message'
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect.poll(async () => await page.getByRole('button', { name: /^Messages/ }).isVisible() ||
    await page.getByPlaceholder('Enter password').isVisible()).toBeTruthy()
  if (await page.getByPlaceholder('Enter password').isVisible()) {
    await page.getByPlaceholder('Enter email').fill('merchant-a@example.test')
    await page.getByPlaceholder('Enter password').fill('test-password-123')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }
  await page.getByRole('button', { name: /^Messages/ }).click()
  await expect(page.getByText('Regular customer', { exact: true })).toBeVisible()
  await expect(page.getByText('New customer message', { exact: true })).toBeVisible()
})

test('发送失败可重试且只保存一条消息 @CHAT-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await openMerchantChat(page)
  f.failNext('POST', '/rest/v1/chat_messages')
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Retry message')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toBeVisible()
  expect(f.data.chat_messages.filter(r => r.text === 'Retry message')).toHaveLength(0)
  await page.getByRole('button', { name: 'Retry failed message' }).click()
  await expect.poll(() => f.data.chat_messages.filter(r => r.text === 'Retry message').length).toBe(1)
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toHaveCount(0)
  await expect(page.getByText('Retry message', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('')
})

test('消息搜索跨页去重并返回搜索结果 @SEARCH-01 @SEARCH-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  const base = f.data.chat_messages[0]
  for (let i = 0; i < 45; i++) {
    const time = Date.UTC(2026, 11, 2, 10, i)
    f.data.chat_messages.push({ ...base, id: 'search-' + i, text: 'Needle ' + i,
      plain_text: 'Needle ' + i, created_at: new Date(time).toISOString(), time_ms: time })
  }
  await openMerchantChat(page)
  await page.getByRole('button', { name: 'Attachments' }).click()
  await page.getByRole('button', { name: 'Search messages' }).click()
  const search = page.getByPlaceholder('Search messages')
  await search.fill('Needle')
  await expect(page.getByText(/^Needle /).first()).toBeVisible()
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.getByText(/^Needle /).count()).toBe(45)
  const results = await page.getByText(/^Needle /).allTextContents()
  expect(new Set(results).size).toBe(45)
  expect(results.map(s => Number(s.replace('Needle ', '')))).toEqual(Array.from({ length: 45 }, (_, i) => 44 - i))
  await page.getByText('Needle 0', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(search).toHaveValue('Needle')
  await expect(page.getByText('Needle 0', { exact: true })).toBeVisible()
})

test('重试旧消息保留新草稿 @CHAT-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  await openMerchantChat(page)
  f.failNext('POST', '/rest/v1/chat_messages')
  const input = page.getByRole('textbox', { name: 'Message', exact: true })
  await input.fill('First failed message')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toBeVisible()
  await input.fill('New draft')
  await page.getByRole('button', { name: 'Retry failed message' }).click()
  await expect.poll(() => f.data.chat_messages.filter(r => r.text === 'First failed message').length).toBe(1)
  await expect(input).toHaveValue('New draft')
})

test('打开一个会话只标记该会话可见的来信已读 @THREADS-05 @CHAT-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedChat(f.data)
  f.data.chat_messages[0].is_read = false
  const other = { store_id: fixtureStore, conversation_id: 'other-conversation', client_id: 'other-client',
    customer_seq: 2, last_message_at: '2026-12-01T10:01:00Z', updated_at: '2026-12-01T10:01:00Z' }
  f.data.chat_conversations.push(other)
  f.data.chat_thread_summaries.push({ ...other, display_name: 'Customer #2', last_preview: 'Private message' })
  f.data.chat_messages.push({ ...other, id: 'other-message', role: 'client', direction: 'inbound',
    text: 'Private message', plain_text: 'Private message', is_read: false,
    created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await expect(page.getByText('2 unread conversations', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
  await expect(page.getByText('Hello customer', { exact: true })).toBeVisible()
  await expect(page.getByText('Private message', { exact: true })).toHaveCount(0)
  const reads = () => f.requests.filter(r => r.path.endsWith('/ndjc_mark_visible_chat_messages_read'))
  await expect.poll(() => reads().length).toBeGreaterThan(0)
  for (const request of reads()) {
    const body = request.body as { p_conversation_id: string; p_as_merchant: boolean; p_message_ids: string[] }
    expect(body.p_conversation_id).toBe('test-conversation')
    expect(body.p_as_merchant).toBe(true)
    expect(body.p_message_ids).toContain('message-one')
    expect(body.p_message_ids).not.toContain('other-message')
  }
  await expect.poll(() => f.data.chat_messages.find(r => r.id === 'message-one')?.is_read).toBe(true)
  expect(f.data.chat_messages.find(r => r.id === 'other-message')?.is_read).toBe(false)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect.poll(async () => await page.getByRole('heading', { name: 'Admin', exact: true }).isVisible() ||
    await page.getByPlaceholder('Enter password').isVisible()).toBeTruthy()
  if (await page.getByPlaceholder('Enter password').isVisible()) {
    await page.getByPlaceholder('Enter email').fill('merchant-a@example.test')
    await page.getByPlaceholder('Enter password').fill('test-password-123')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }
  await expect(page.getByText('1 unread conversations', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #2', { exact: true }).click()
  await expect(page.getByText('Private message', { exact: true })).toBeVisible()
  await expect.poll(() => f.data.chat_messages.find(r => r.id === 'other-message')?.is_read).toBe(true)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect.poll(async () => await page.getByRole('heading', { name: 'Admin', exact: true }).isVisible() ||
    await page.getByPlaceholder('Enter password').isVisible()).toBeTruthy()
  if (await page.getByPlaceholder('Enter password').isVisible()) {
    await page.getByPlaceholder('Enter email').fill('merchant-a@example.test')
    await page.getByPlaceholder('Enter password').fill('test-password-123')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }
  await expect(page.getByText('Customer conversations', { exact: true })).toBeVisible()
  expect(f.data.chat_messages.filter(r => r.role === 'client' && r.is_read === false)).toHaveLength(0)
})
