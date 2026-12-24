import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('顾客上传图片后商家查看并打开预览 @CHAT-03 G-X39', async ({ browser, context, page }) => {
  const merchant = await installBusinessFixture(context)
  const guestContext = await browser.newContext()
  const guestFixture = await installBusinessFixture(guestContext, { guestId: '00000000-0000-4000-8000-000000000002', sharedData: merchant.data })
  const guest = await guestContext.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await guest.locator('input[type=file]').first().setInputFiles({
      name: 'photo.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
    })
    await guest.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => merchant.data.chat_messages.some(r => r.has_images === true)).toBe(true)
    await page.addInitScript(() => {
      const click = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) {
          (window as unknown as { savedImageUrl: string }).savedImageUrl = this.href
          return
        }
        click.call(this)
      }
    })
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Messages/ }).click()
    await page.getByText('Customer #1', { exact: true }).first().click()
    await expect(page.getByRole('img', { name: 'Chat image' }).first()).toBeVisible()
    await page.locator('.ndjc-chat-single-image-bubble').first().click()
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Download', exact: true }).click()
    await page.getByRole('dialog', { name: 'Download image' }).getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Download', exact: true }).click()
    await page.getByRole('dialog', { name: 'Download image' }).getByRole('button', { name: 'Save' }).click()
    expect(await page.evaluate(() => (window as unknown as { savedImageUrl: string }).savedImageUrl)).toContain('/chat-images/')
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect.poll(() => guestFixture.chatImageSignatureResults.some(result => result.allowed.length > 0)).toBeTruthy()
    await expect(guest.getByRole('img', { name: 'Chat image' }).first()).toBeVisible()
  } finally { await guestContext.close() }
})
