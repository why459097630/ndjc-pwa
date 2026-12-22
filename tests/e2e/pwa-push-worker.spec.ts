import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test.use({ serviceWorkers: 'allow' })
test.skip(!process.env.NDJC_E2E_PRODUCTION, '需要正式构建以运行真实 Service Worker')

test('真实 Service Worker 接收模拟推送并请求展示通知', async ({ context, page }) => {
  await installBusinessFixture(context)
  const origin = 'http://127.0.0.1:3100'
  await context.grantPermissions(['notifications'], { origin })
  const cdp = await context.newCDPSession(page)
  const registrations = new Map<string, string>()
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: updates }) => {
    for (const item of updates) {
      if (item.isDeleted) registrations.delete(item.scopeURL)
      else registrations.set(item.scopeURL, item.registrationId)
    }
  })
  await cdp.send('ServiceWorker.enable')
  await page.goto('/pwa/' + fixtureStore)
  await expect.poll(() => registrations.get(origin + '/')).toBeTruthy()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const worker = context.serviceWorkers()[0]
  // Headless Chromium may deny native notification display even when permissions are granted.
  // Observe the real worker's display request without relying on an OS notification center.
  await worker.evaluate(() => {
    const scope = globalThis as any
    scope.__pushDebug = { received: false, title: '', store: '' }
    scope.addEventListener('push', () => { scope.__pushDebug.received = true })
    scope.registration.showNotification = async (title: string, options: any) => {
      scope.__pushDebug.title = title
      scope.__pushDebug.store = options.data.store_id
    }
  })
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin, registrationId: registrations.get(origin + '/')!,
    data: JSON.stringify({ title: 'Test update', body: 'New announcement',
      data: { store_id: fixtureStore, push_type: 'announcement', announcement_id: 'test-push' } })
  })
  await expect.poll(() => worker.evaluate(() => (globalThis as any).__pushDebug))
    .toEqual({ received: true, title: 'Test update', store: fixtureStore })
  await cdp.detach()
})
