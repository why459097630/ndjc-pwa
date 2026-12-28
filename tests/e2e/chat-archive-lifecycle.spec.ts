import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function guestChat(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
}
async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('')
  await expect(page.locator('[id^="chat-message-"]').getByText(text, { exact: true })).toBeVisible()
}
async function merchantList(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Messages/ }).click()
}
test('归档后游客再发消息恢复名称与完整历史，另一商家设备同步', async ({ browser, context, page }) => {
  test.setTimeout(150000)
  const f = await installBusinessFixture(context)
  const guestContext = await browser.newContext()
  const secondContext = await browser.newContext()
  try {
    await installBusinessFixture(guestContext, { sharedData: f.data })
    await installBusinessFixture(secondContext, { sharedData: f.data })
    const guest = await guestContext.newPage()
    const second = await secondContext.newPage()
    await guestChat(guest)
    await send(guest, 'First history')
    await send(guest, 'Second history')
    await merchantList(page)
    await merchantList(second)
    const thread = page.getByRole('button', { name: /Customer #1/ }).first()
    await thread.click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Regular client')
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Regular client', { exact: true })).toBeVisible()
    await expect(second.getByText('Regular client', { exact: true })).toBeVisible({ timeout: 40000 })
    await page.getByRole('button', { name: /Regular client/ }).first().click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Archive conversation' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click()
    await expect(page.getByRole('button', { name: /Regular client/ })).toHaveCount(0, { timeout: 40000 })
    await expect(second.getByRole('button', { name: /Regular client/ })).toHaveCount(0, { timeout: 40000 })
    await expect(guest.getByText('First history', { exact: true })).toBeVisible()
    await send(guest, 'New after archive')
    await expect(page.getByText('Regular client', { exact: true })).toBeVisible({ timeout: 40000 })
    await expect(second.getByText('Regular client', { exact: true })).toBeVisible({ timeout: 40000 })
    await page.getByText('Regular client', { exact: true }).click()
    for (const text of ['First history', 'Second history', 'New after archive']) {
      await expect(page.getByText(text, { exact: true })).toBeVisible()
    }
    expect(f.data.chat_messages).toHaveLength(3)
    expect(f.data.chat_thread_meta[0]).toMatchObject({ merchant_alias: 'Regular client', merchant_archived: false })
  } finally { await guestContext.close(); await secondContext.close() }
})

test('改名和归档失败保留原状态并可重试', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const thread = { store_id: fixtureStore, conversation_id: 'cloud:' + fixtureStore + ':client',
    client_id: 'client', customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  f.data.chat_conversations.push(thread)
  f.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: 'Hello' })
  await merchantList(page)
  await page.getByRole('button', { name: /Customer #1/ }).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Saved name')
  f.failNext('POST', '/rest/v1/rpc/ndjc_merchant_chat_thread_action')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(f.data.chat_thread_meta).toHaveLength(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved name', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Saved name/ }).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Archive conversation' }).click()
  f.failNext('POST', '/rest/v1/rpc/ndjc_merchant_chat_thread_action')
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(f.data.chat_thread_meta[0].merchant_archived).toBe(false)
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByRole('button', { name: /Saved name/ })).toHaveCount(0)
})
