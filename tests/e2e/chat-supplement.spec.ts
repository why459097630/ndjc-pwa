import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const guestA = '00000000-0000-4000-8000-000000000002'
const guestB = '00000000-0000-4000-8000-000000000003'
async function merchantList(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
}
async function guestChat(page: Page) {
  await page.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
}
async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
}
async function seedGuests(browser: import('@playwright/test').Browser, data: Record<string, Record<string, unknown>[]>) {
  const a = await browser.newContext()
  const b = await browser.newContext()
  await installBusinessFixture(a, { guestId: guestA, sharedData: data })
  await installBusinessFixture(b, { guestId: guestB, sharedData: data })
  const pa = await a.newPage()
  const pb = await b.newPage()
  await guestChat(pa)
  await send(pa, 'Message from A')
  await expect.poll(() => data.chat_messages.some(r => r.text === 'Message from A')).toBeTruthy()
  await guestChat(pb)
  await send(pb, 'Message from B')
  await expect.poll(() => data.chat_messages.some(r => r.text === 'Message from B')).toBeTruthy()
  return { a, b, pa, pb }
}

test('G-X29 G-X30 商家置顶与删除会话不影响顾客消息', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const guests = await seedGuests(browser, f.data)
  try {
    await merchantList(page)
    const first = page.getByRole('button', { name: /Customer #1/ }).first()
    await first.click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click()
    await expect(page.getByLabel('Pinned')).toBeVisible()
    await first.click({ button: 'right' })
    await expect(page.getByRole('menuitem', { name: 'Unpin' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Archive conversation' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click()
    await expect(page.getByRole('button', { name: /Customer #1/ })).toHaveCount(0)
    await guests.pa.reload()
    await guests.pa.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(guests.pa.getByText('Message from A', { exact: true })).toBeVisible()
    await expect(guests.pa.getByText('Message from B', { exact: true })).toHaveCount(0)
  } finally { await guests.a.close(); await guests.b.close() }
})

test('G-X31 G-THREADS-05 G-CHAT-06 @CHAT-06 引用发送后顾客定位且隔离其他会话', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const guests = await seedGuests(browser, f.data)
  try {
    await merchantList(page)
    await page.getByText('Customer #1', { exact: true }).first().click()
    await page.getByText('Message from A', { exact: true }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Quote' }).click()
    await send(page, 'Reply to A')
    await expect.poll(() => f.data.chat_messages.filter(r => r.plain_text === 'Reply to A').length).toBe(1)
    const sentQuote = page.locator('.ndjc-chat-quote-block').first()
    await expect(sentQuote.locator('span').first()).toHaveCSS('background-color', 'rgb(248, 250, 252)')
    await expect(sentQuote.locator('span').first()).toHaveCSS('border-top-color', 'rgb(203, 213, 225)')
    await expect(sentQuote.locator('strong')).toHaveCSS('color', 'rgb(15, 23, 42)')
    await guests.pa.reload()
    await guests.pa.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(guests.pa.getByText('Reply to A', { exact: true })).toBeVisible()
    const receivedQuote = guests.pa.locator('.ndjc-chat-quote-block').first()
    await expect(receivedQuote.locator('span').first()).toHaveCSS('background-color', 'rgb(248, 250, 252)')
    await expect(receivedQuote.locator('span').first()).toHaveCSS('border-top-color', 'rgb(203, 213, 225)')
    await expect(receivedQuote.locator('strong')).toHaveCSS('color', 'rgb(15, 23, 42)')
    await guests.pa.locator('.ndjc-chat-quote-width-shell button').first().click()
    await expect(guests.pa.getByText('Message from A', { exact: true }).first()).toBeVisible()
    await expect(guests.pa.getByText('Message from B', { exact: true })).toHaveCount(0)
    await guests.pb.reload()
    await guests.pb.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(guests.pb.getByText('Reply to A', { exact: true })).toHaveCount(0)
  } finally { await guests.a.close(); await guests.b.close() }
})

test('G-CHAT-04 写入后响应丢失重试不产生重复消息', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedHistory(f.data, 1)
  await merchantList(page)
  await page.getByText('Customer #1', { exact: true }).first().click()
  f.failAfterWriteNext('POST', '/rest/v1/chat_messages')
  await send(page, 'Uncertain delivery')
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toBeVisible()
  expect(f.data.chat_messages.filter(r => r.text === 'Uncertain delivery')).toHaveLength(1)
  await page.getByRole('button', { name: 'Retry failed message' }).click()
  await expect(page.getByRole('button', { name: 'Retry failed message' })).toHaveCount(0)
  expect(f.data.chat_messages.filter(r => r.text === 'Uncertain delivery')).toHaveLength(1)
  await expect(page.getByText('Uncertain delivery', { exact: true })).toHaveCount(1)
})

function seedHistory(data: Record<string, Record<string, unknown>[]>, count: number) {
  const base = { store_id: fixtureStore, conversation_id: 'cloud:' + fixtureStore + ':' + guestA, client_id: guestA, customer_seq: 1, last_message_at: '2026-12-01T10:44:00Z', updated_at: '2026-12-01T10:44:00Z' }
  data.chat_conversations.push(base)
  data.chat_thread_summaries.push({ ...base, display_name: 'Customer #1', last_preview: 'History 44' })
  for (let i = 0; i < count; i++) {
    const time = Date.UTC(2026, 11, 1, 10, i)
    data.chat_messages.push({ ...base, id: 'history-' + i, role: 'client', direction: 'inbound',
      text: 'History ' + i, plain_text: 'History ' + i, time_ms: time, created_at: new Date(time).toISOString() })
  }
}

test('G-X36 G-X41 历史搜索分页定位后返回原搜索', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedHistory(f.data, 45)
  await merchantList(page)
  await page.getByText('Customer #1', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Attachments' }).click()
  await page.getByRole('button', { name: 'Search messages' }).click()
  await page.getByPlaceholder('Search messages').fill('History')
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.getByText(/^History \d+$/).count()).toBe(45)
  await page.getByText('History 0', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  await expect(page.getByText('History 0', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByPlaceholder('Search messages')).toHaveValue('History')
  await expect(page.getByText('History 0', { exact: true })).toBeVisible()
})
