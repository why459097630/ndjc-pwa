import { test, expect } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { buildNdjcChatPayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

for (const broken of [false, true]) {
  test(broken ? '失效图片显示提示并可退出 @MEDIA-02' : '聊天图片打开预览后返回会话 @MEDIA-01', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    const url = fixtureOrigin + (broken ? '/bad-image.png' : '/fixture-image.png')
    if (broken) await context.route('**/bad-image.png', route => route.fulfill({ status: 404, body: 'Missing' }))
    const thread = { store_id: fixtureStore, conversation_id: 'media-thread', client_id: 'test-client',
      customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
    f.data.chat_conversations.push(thread)
    f.data.chat_thread_summaries.push({ ...thread, last_preview: '[Photo]' })
    f.data.chat_messages.push({ ...thread, id: 'photo-message', role: 'client', direction: 'inbound',
      text: buildNdjcChatPayload({ rawBody: '', imageUris: [url] }), image_urls: [url], has_images: true,
      created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Messages/ }).click()
    await page.getByText('Customer #1', { exact: true }).first().click()
    if (broken) await expect(page.getByText('Image unavailable', { exact: true }).first()).toBeVisible()
    else await expect(page.getByRole('img', { name: 'Chat image' }).first()).toBeVisible()
    await page.locator('.ndjc-chat-single-image-bubble').first().click()
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  })
}
