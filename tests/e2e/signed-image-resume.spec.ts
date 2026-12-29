import { test, expect } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { buildNdjcChatPayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

function resume() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
  document.dispatchEvent(new Event('visibilitychange'))
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
}

test('商品卡片续签期间保留已显示图片', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const path = fixtureStore + '/items/card.png'
  fixture.data.dishes.find(row => row.id === 'dish-hair')!.image_url =
    fixtureOrigin + '/storage/v1/object/public/dish-images/' + path
  let renew = false
  let imageRequested = false
  let releaseImage!: () => void
  const delay = new Promise<void>(resolve => { releaseImage = resolve })
  await context.route('**/storage/v1/object/sign/dish-images', async route => {
    if (!renew) return route.fallback()
    const paths: string[] = route.request().postDataJSON().paths
    return route.fulfill({ json: paths.map(p => ({
      path: p, signedURL: '/object/sign/dish-images/' + p + '?token=renewed'
    })) })
  })
  await context.route('**/storage/v1/object/sign/dish-images/**', async route => {
    if (!route.request().url().includes('token=renewed')) return route.fallback()
    imageRequested = true
    await delay
    return route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  const image = page.getByRole('img', { name: 'Test Haircut' }).first()
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const original = (await image.getAttribute('src'))!
  renew = true
  await page.evaluate(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 500_000
  })
  await page.evaluate(resume)
  await expect.poll(() => imageRequested).toBe(true)
  const oldImage = page.locator('img[src="' + original + '"]').first()
  await expect.poll(() => oldImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  releaseImage()
  await expect.poll(() => page.locator('img').evaluateAll(images => images.some(img =>
    (img as HTMLImageElement).src.includes('token=renewed') && (img as HTMLImageElement).naturalWidth > 0
  ))).toBe(true)
})

for (const bucket of ['chat-images', 'announcement-images'] as const) {
  test(bucket + ' 恢复与续签保留已显示图片', async ({ context, page }) => {
    const fixture = await installBusinessFixture(context)
    const path = fixtureStore + (bucket === 'chat-images' ? '/test-client/photo.png' : '/news/cover.png')
    const publicUrl = fixtureOrigin + '/storage/v1/object/public/' + bucket + '/' + path
    if (bucket === 'chat-images') {
      const thread = { store_id: fixtureStore, conversation_id: 'resume-media', client_id: 'test-client',
        customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
      fixture.data.chat_conversations.push(thread)
      fixture.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: '[Photo]' })
      fixture.data.chat_messages.push({ ...thread, id: 'resume-photo', role: 'client', direction: 'inbound',
        text: buildNdjcChatPayload({ rawBody: '', imageUris: [publicUrl] }), image_urls: [publicUrl], has_images: true,
        created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
    } else {
      fixture.data.announcements.find(row => row.id === 'ann-test')!.cover_url = publicUrl
    }
    let mode: 'normal' | 'fail' | 'renew' = 'normal'
    let requests = 0
    let imageRequested = false
    let releaseImage!: () => void
    const delay = new Promise<void>(resolve => { releaseImage = resolve })
    await context.route('**/storage/v1/object/sign/' + bucket, async route => {
      requests++
      if (mode === 'fail') return route.fulfill({ status: 503, json: {} })
      if (mode === 'renew') {
        const paths: string[] = route.request().postDataJSON().paths
        return route.fulfill({ json: paths.map(p => ({
          path: p, signedURL: '/object/sign/' + bucket + '/' + p + '?token=renewed'
        })) })
      }
      return route.fallback()
    })
    await context.route('**/storage/v1/object/sign/' + bucket + '/**', async route => {
      if (!route.request().url().includes('token=renewed')) return route.fallback()
      imageRequested = true
      await delay
      return route.fallback()
    })
    await page.goto('/pwa/' + fixtureStore)
    if (bucket === 'chat-images') {
      await signIn(page)
      await page.getByRole('button', { name: /^Messages/ }).click()
      await page.getByText('Customer #1', { exact: true }).first().click()
    } else {
      await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
    }
    const image = page.getByRole('img', { name: bucket === 'chat-images' ? 'Chat image' : 'Announcement cover' }).first()
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    const original = (await image.getAttribute('src'))!
    const initial = requests
    await page.evaluate(resume)
    await page.waitForTimeout(400)
    expect(requests).toBe(initial)
    await expect(image).toHaveAttribute('src', original)
    await page.evaluate(() => {
      const now = Date.now.bind(Date)
      Date.now = () => now() + 500_000
    })
    mode = 'fail'
    const failure = page.waitForResponse(r => r.url().endsWith('/sign/' + bucket) && r.status() === 503)
    await page.evaluate(resume)
    await failure
    await expect(image).toHaveAttribute('src', original)
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    mode = 'renew'
    await page.evaluate(resume)
    await expect.poll(() => imageRequested).toBe(true)
    const oldImage = page.locator('img').filter({ visible: true }).and(page.locator('img[src="' + original + '"]')).first()
    await expect.poll(() => oldImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    releaseImage()
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.src.includes('token=renewed') && img.naturalWidth > 0)).toBe(true)
  })
}
