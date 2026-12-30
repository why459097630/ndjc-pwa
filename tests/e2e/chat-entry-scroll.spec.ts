import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('打开长会话直接定位底部，不逐帧滑过历史消息', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const thread = {
    store_id: fixtureStore, conversation_id: 'scroll-thread', client_id: 'scroll-client',
    customer_seq: 1, last_message_at: '2026-12-01T11:00:00Z',
    updated_at: '2026-12-01T11:00:00Z'
  }
  fixture.data.chat_conversations.push(thread)
  fixture.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: 'History 39' })
  for (let i = 0; i < 40; i++) {
    const created = new Date(Date.UTC(2026, 11, 1, 10, i))
    fixture.data.chat_messages.push({
      ...thread, id: 'scroll-' + i, role: 'client', direction: 'inbound',
      text: 'History ' + i, plain_text: 'History ' + i, image_urls: [], has_images: false,
      time_ms: created.getTime(), created_at: created.toISOString()
    })
  }

  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!
    const writes: { value: number; bottom: number }[] = []
    ;(window as unknown as { chatScrollWrites: typeof writes }).chatScrollWrites = writes
    Object.defineProperty(Element.prototype, 'scrollTop', {
      ...descriptor,
      set(this: Element, value: number) {
        if (this.classList.contains('ndjc-conversation-body')) {
          writes.push({ value, bottom: Math.max(0, this.scrollHeight - this.clientHeight) })
        }
        descriptor.set!.call(this, value)
      }
    })
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
  const body = page.locator('.ndjc-conversation-body')
  await expect(body).toBeVisible()
  await expect.poll(() => body.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(200)
  await expect.poll(() => body.evaluate(el => Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop))).toBeLessThanOrEqual(1)
  // Include the delayed layout corrections in the observation.
  await page.waitForTimeout(250)
  const writes = await page.evaluate(() =>
    (window as unknown as { chatScrollWrites: { value: number; bottom: number }[] }).chatScrollWrites)
  expect(writes.some(write => write.bottom > 200)).toBeTruthy()
  expect(writes.filter(write => write.bottom > 200 && Math.abs(write.value - write.bottom) > 1)).toEqual([])

  const readingTop = await body.evaluate(el => {
    el.scrollTop = Math.floor((el.scrollHeight - el.clientHeight) / 2)
    return el.scrollTop
  })
  await page.waitForTimeout(250)
  expect(await body.evaluate(el => el.scrollTop)).toBeCloseTo(readingTop, 0)

  async function readingAnchor() {
    return body.evaluate(el => {
      const top = el.getBoundingClientRect().top
      const message = Array.from(el.querySelectorAll<HTMLElement>('[id^="chat-message-"]'))
        .find(item => item.getBoundingClientRect().bottom > top)
      return { id: message?.id, offset: message ? message.getBoundingClientRect().top - top : 0 }
    })
  }

  const anchor = await readingAnchor()
  expect(anchor.id).toBeTruthy()
  for (const destination of ['Search messages', 'View photos']) {
    await page.getByRole('button', { name: 'Attachments' }).click()
    await page.getByRole('button', { name: destination }).click()
    if (destination === 'Search messages') {
      await page.getByPlaceholder('Search messages').fill('History')
    }
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(body).toBeVisible()
    await expect.poll(async () => (await readingAnchor()).id).toBe(anchor.id)
    await page.waitForTimeout(250)
    const restored = await readingAnchor()
    expect(restored.id).toBe(anchor.id)
    expect(Math.abs(restored.offset - anchor.offset)).toBeLessThanOrEqual(2)
  }
})
