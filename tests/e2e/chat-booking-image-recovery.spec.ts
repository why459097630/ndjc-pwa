import { test, expect, type Locator } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { buildNdjcAppointmentSharePayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

async function expectLoadedImage(scope: Locator) {
  const image = scope.locator('img').first()
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).complete &&
    (node as HTMLImageElement).naturalWidth > 0)).toBe(true)
}

for (const mode of ['missing', 'expired'] as const) {
  test('预约引用恢复商品图片 ' + mode, async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    const path = fixtureStore + '/items/hair.png'
    const publicUrl = fixtureOrigin + '/storage/v1/object/public/dish-images/' + path
    const expiredUrl = fixtureOrigin + '/storage/v1/object/sign/dish-images/' + path + '?token=expired'
    f.data.dishes.find(dish => dish.id === 'dish-hair')!.image_url = publicUrl
    let expiredRequests = 0
    let releaseSigning = () => {}
    if (mode === 'missing') {
      const signingAllowed = new Promise<void>(resolve => { releaseSigning = resolve })
      await context.route(fixtureOrigin + '/storage/v1/object/sign/dish-images', async route => {
        await signingAllowed
        await route.fallback()
      })
    }
    await context.route('**/*token=expired*', route => {
      expiredRequests++
      return route.fulfill({ status: 403, body: 'Expired' })
    })
    // The product is absent from the initial catalog and available when the chat opens.
    const dishIndex = f.data.dishes.findIndex(dish => dish.id === 'dish-hair')
    const [dish] = f.data.dishes.splice(dishIndex, 1)
    const thread = { store_id: fixtureStore, conversation_id: 'image-recovery', client_id: 'test-client',
      customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
    f.data.chat_conversations.push(thread)
    f.data.chat_thread_summaries.push({ ...thread, display_name: 'Customer #1', last_preview: '[Booking]' })
    const appointment = { appointmentId: 'old-booking', title: 'Test Haircut', preferredDate: '2026-12-31',
      preferredTime: '10:00', statusLabel: 'Cancelled by customer', cancelledBy: 'customer', cancelledAt: null,
      imageUrl: mode === 'missing' ? null : expiredUrl, customerName: 'Customer', customerContact: '',
      note: '', sourceDishId: 'dish-hair', priceText: '$25', originalPriceText: null, discountPriceText: null,
      categoryText: null, itemAvailable: true, createdAtText: 'Dec 26' }
    f.data.chat_messages.push({ ...thread, id: 'audit-msg', role: 'client', direction: 'inbound',
      text: buildNdjcAppointmentSharePayload(appointment), created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Messages/ }).click()
    f.data.dishes.splice(dishIndex, 0, dish)
    await page.getByText('Customer #1', { exact: true }).first().click()
    const bubble = page.locator('.ndjc-appointment-card-bubble').first()
    await expect(bubble.getByText('Cancelled by customer', { exact: true })).toBeVisible()
    if (mode === 'expired') await expectLoadedImage(bubble)
    await bubble.getByText('Test Haircut', { exact: true }).click()
    await expect(page.getByText('Booking details', { exact: true })).toBeVisible()
    releaseSigning()
    await expectLoadedImage(page.getByRole('dialog').last())
    await expectLoadedImage(bubble)
    expect(expiredRequests).toBe(0)
    await expect.poll(() => f.requests.some(request => request.path === '/storage/v1/object/sign/dish-images')).toBe(true)
    if (mode === 'missing') {
      expect(f.requests.some(request => request.path === '/rest/v1/dishes' &&
        decodeURIComponent(request.query).includes('dish-hair'))).toBe(true)
    }
  })
}
