import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-X06 G-X32 详情底栏联系商家后单独发送商品并双端查看', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(guestContext, {
    guestId: '00000000-0000-4000-8000-000000000002', sharedData: f.data
  })
  const guest = await guestContext.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    const pending = guest.locator('.ndjc-pending-product-bar')
    await expect(pending).toBeVisible()
    await expect(pending.getByText('Test Haircut', { exact: true })).toBeVisible()
    expect(f.data.chat_messages).toHaveLength(0)
    await pending.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.length).toBe(1)
    await guest.getByRole('textbox', { name: 'Message', exact: true }).fill('Question about haircut')
    await guest.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.some(r => r.text === 'Question about haircut')).toBe(true)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Messages/ }).click()
    await page.getByText('Customer #1', { exact: true }).first().click()
    await expect(page.getByText('Question about haircut', { exact: true })).toBeVisible()
    await page.getByText('Test Haircut', { exact: true }).first().click()
    await expect(page.getByRole('heading', { name: 'Test Haircut' })).toBeVisible()
  } finally { await guestContext.close() }
})
