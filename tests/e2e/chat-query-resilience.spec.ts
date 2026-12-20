import { test, expect, type Page } from '@playwright/test'
import { fixtureStore, fixtureOrigin } from './cloud-fixture'
import { installBusinessFixture, signIn, type Row } from './business-fixture'
import { buildNdjcChatPayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

function seed(data: Record<string, Row[]>, count = 1, photos = false) {
  const thread = { store_id: fixtureStore, conversation_id: 'query-thread', client_id: 'query-client',
    customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  data.chat_conversations.push(thread)
  data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: 'Query message' })
  for (let i = 0; i < count; i++) {
    const url = fixtureOrigin + '/fixture-image.png?photo=' + i
    data.chat_messages.push({ ...thread, id: 'query-' + String(i).padStart(3, '0'), role: 'client',
      direction: 'inbound', text: photos ? buildNdjcChatPayload({ rawBody: '', imageUris: [url] }) : 'Query message ' + i,
      plain_text: photos ? '' : 'Query message ' + i, image_urls: photos ? [url] : [], has_images: photos,
      time_ms: 1796119200000, created_at: '2026-12-01T10:00:00Z' })
  }
}
async function list(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
}
async function thread(page: Page) {
  await list(page)
  await page.getByText('Customer #1', { exact: true }).first().click()
}
async function attachment(page: Page, name: string) {
  await page.getByRole('button', { name: 'Attachments' }).click()
  await page.getByRole('button', { name }).click()
}

test('文字查询失败显示重试，恢复后可定位并返回', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data, 2)
  await thread(page)
  await attachment(page, 'Search messages')
  f.failNext('POST', '/rest/v1/rpc/ndjc_chat_message_search_page')
  await page.getByPlaceholder('Search messages').fill('Query message')
  await expect(page.locator('section[role=alert]')).toContainText('Failed to search messages.')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Query message 0', { exact: true })).toBeVisible()
  await page.getByText('Query message 0', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByPlaceholder('Search messages')).toHaveValue('Query message')
})

test('图片查询失败可重试，分页同时间图片并预览返回', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data, 45, true)
  await thread(page)
  await page.getByRole('button', { name: 'Attachments' }).click()
  f.failNext('POST', '/rest/v1/rpc/ndjc_chat_media_page')
  await page.getByRole('button', { name: 'View photos' }).click()
  await expect(page.locator('section[role=alert]')).toContainText('Failed to load media.')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.locator('.ndjc-chat-media-gallery-tile').first()).toBeVisible()
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.ndjc-chat-media-gallery-tile')).toHaveCount(45)
  await page.locator('.ndjc-chat-media-gallery-tile').first().click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.ndjc-chat-media-gallery-tile')).toHaveCount(45)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
})

test('会话搜索分页的旧响应不能覆盖新关键词，失败可重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  for (let i = 1; i <= 36; i++) {
    const row = { store_id: fixtureStore, conversation_id: 'race-' + i, client_id: 'client-' + i,
      customer_seq: i, merchant_alias: i === 36 ? 'Beta customer' : 'Alpha ' + i,
      display_name: i === 36 ? 'Beta customer' : 'Alpha ' + i, last_preview: 'Preview',
      last_message_at: new Date(Date.UTC(2026, 0, i)).toISOString() }
    f.data.chat_conversations.push(row)
    f.data.chat_thread_summaries.push(row)
    f.data.chat_thread_meta.push({ store_id: fixtureStore, conversation_id: row.conversation_id,
      merchant_alias: row.merchant_alias, merchant_archived: false })
  }
  await list(page)
  const search = page.getByPlaceholder('Search customers')
  f.failNext('POST', '/rest/v1/rpc/ndjc_chat_thread_search_page')
  await search.fill('Alpha')
  await expect(page.locator('section[role=alert]')).toContainText('Failed to search conversations.')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText(/^Alpha /).first()).toBeVisible()
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_chat_thread_search_page')
  try {
    await page.locator('.ndjc-merchant-chat-list-scroll').evaluate(element => {
      element.scrollTop = element.scrollHeight
    })
    await expect.poll(() => f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_chat_thread_search_page' &&
      (r.body as any)?.p_offset === 20)).toBeTruthy()
    await search.fill('Beta')
    await expect(page.getByText('Beta customer', { exact: true })).toBeVisible()
    const response = page.waitForResponse(r => r.url().includes('/rest/v1/rpc/ndjc_chat_thread_search_page') &&
      r.request().postDataJSON()?.p_offset === 20)
    release()
    await response
    await expect(page.getByText(/^Alpha /)).toHaveCount(0)
    await expect(page.getByText('Beta customer', { exact: true })).toBeVisible()
  } finally { release() }
})

test('图片上传中途失败清理本次临时文件，保留草稿供重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await thread(page)
  const images = await page.evaluate(() => ['red', 'blue'].map(color => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 32, 32)
    return canvas.toDataURL('image/png').split(',')[1]
  }))
  await page.locator('input[type=file]:not([capture])').setInputFiles(images.map((image, i) => ({
    name: 'photo' + i + '.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64')
  })))
  await expect(page.locator('[data-draft-image-preview-url]')).toHaveCount(2)
  f.failChatUploadsAfter(4, 1)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.requests.some(r => r.method === 'DELETE' && r.path === '/storage/v1/object/chat-images')).toBeTruthy()
  await expect.poll(() => f.data.fixture_chat_objects.length).toBe(0)
  expect(f.data.chat_messages).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.length).toBe(3)
  expect(f.data.fixture_chat_objects.length).toBeGreaterThan(0)
})

test('图片消息写入失败后保留已上传文件供安全重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data)
  await thread(page)
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'green'
    ctx.fillRect(0, 0, 32, 32)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.locator('input[type=file]:not([capture])').setInputFiles({
    name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64')
  })
  await expect(page.locator('[data-draft-image-preview-url]')).toHaveCount(1)
  f.failNext('POST', '/rest/v1/chat_messages')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toBeVisible()
  expect(f.data.fixture_chat_objects).toHaveLength(4)
  expect(f.requests.some(r => r.method === 'DELETE' && r.path === '/storage/v1/object/chat-images')).toBeFalsy()
  await page.getByRole('button', { name: 'Retry failed message' }).click()
  await expect.poll(() => f.data.chat_messages.length).toBe(2)
  expect(f.data.fixture_chat_objects).toHaveLength(4)
})

test('特殊字符按原文搜索，本地隐藏消息不截断后续页', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seed(f.data, 32)
  f.data.chat_messages.forEach((row, i) => {
    row.text = row.plain_text = 'Rate% ' + i
    row.time_ms = 1796119200000 + i
  })
  f.data.chat_messages.push({ ...f.data.chat_messages[0], id: 'unrelated', text: 'Other text', plain_text: 'Other text' })
  await context.addInitScript(({ store }) => {
    localStorage.setItem('ndjc_showcase_chat_repository_' + store + '_deleted_message_tombstones', JSON.stringify([
      { storeId: store, conversationId: 'query-thread', messageId: 'query-031', kind: 'message', deletedAtMs: Date.now() }
    ]))
  }, { store: fixtureStore })
  await thread(page)
  await attachment(page, 'Search messages')
  await page.getByPlaceholder('Search messages').fill('Rate%')
  await expect(page.getByText('Rate% 30', { exact: true })).toBeVisible()
  await expect(page.getByText('Rate% 31', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Load more' }).evaluate(element => {
    element.scrollIntoView({ block: 'end' })
  })
  await expect(page.getByText('Rate% 0', { exact: true })).toBeVisible()
  await expect(page.getByText('Other text', { exact: true })).toHaveCount(0)
})
