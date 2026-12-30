import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test.use({ serviceWorkers: 'allow' })
test.skip(!process.env.NDJC_E2E_PRODUCTION, '需要正式构建以验证真实 Service Worker')

test('离线关闭公告及总通知后，服务工作线程拦截对应推送', async ({ context, page }) => {
  await installBusinessFixture(context)
  await context.grantPermissions(['notifications'])
  await page.addInitScript(store => {
    localStorage.setItem('ndjc_notification_device:' + encodeURIComponent(store), JSON.stringify({ enabled: true }))
    localStorage.setItem('ndjc_announcement_notifications:' + encodeURIComponent(store), '1')
  }, fixtureStore)
  const cdp = await context.newCDPSession(page)
  const registrations = new Map<string, string>()
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: updates }) => {
    for (const item of updates) if (!item.isDeleted) registrations.set(item.scopeURL, item.registrationId)
  })
  await cdp.send('ServiceWorker.enable')
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const origin = 'http://127.0.0.1:3100'
  await expect.poll(() => registrations.get(origin + '/')).toBeTruthy()
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(() => {
    const scope = globalThis as any
    scope.__pushEvents = 0
    scope.__shownPushes = []
    scope.__pushDecisions = []
    const originalAccess = scope.ndjcHasLocalNotificationAccess
    scope.ndjcHasLocalNotificationAccess = async (payload: unknown) => {
      const allowed = await originalAccess(payload)
      scope.__pushDecisions.push(allowed)
      return allowed
    }
    scope.addEventListener('push', () => scope.__pushEvents++)
    scope.registration.showNotification = async (_title: string, options: any) => {
      scope.__shownPushes.push(options.data.push_type)
    }
  })
  const deliver = async (type: string, store = fixtureStore) => {
    const before = await worker.evaluate(() => (globalThis as any).__pushEvents)
    const decisionsBefore = await worker.evaluate(() => (globalThis as any).__pushDecisions.length)
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin, registrationId: registrations.get(origin + '/')!,
      data: JSON.stringify({ title: 'Test', body: 'Update', data: {
        store_id: store, push_type: type, open_as: 'client',
        target_audience: type === 'announcement' ? 'announcement_subscriber' : 'appointment_client'
      } })
    })
    await expect.poll(() => worker.evaluate(() => (globalThis as any).__pushEvents)).toBe(before + 1)
    await expect.poll(() => worker.evaluate(() => (globalThis as any).__pushDecisions.length)).toBeGreaterThanOrEqual(decisionsBefore + 1)
  }
  await deliver('announcement')
  await expect.poll(() => worker.evaluate(() => (globalThis as any).__shownPushes)).toEqual(['announcement'])
  await page.getByRole('button', { name: 'Open app setup' }).click()
  const master = page.getByRole('button', { name: 'Push notifications', exact: true })
  const announcements = page.getByRole('button', { name: 'Update notifications', exact: true })
  await expect(master).toHaveAttribute('aria-pressed', 'true')
  await context.setOffline(true)
  await announcements.click()
  await expect(announcements).toHaveAttribute('aria-pressed', 'false')
  const allowed = async (type: string) => worker.evaluate(async ({ store, type }) =>
    (globalThis as any).ndjcHasLocalNotificationAccess({ store_id: store, push_type: type }), { store: fixtureStore, type })
  await expect.poll(() => allowed('announcement')).toBe(false)
  expect(await allowed('appointment_status')).toBe(true)
  await deliver('announcement')
  await deliver('appointment_status')
  await expect.poll(() => worker.evaluate(() => (globalThis as any).__shownPushes))
    .toEqual(['announcement', 'appointment_status'])
  await master.click()
  await expect(master).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => allowed('appointment_status')).toBe(false)
  await deliver('appointment_status')
  await deliver('appointment_status', 'other-store')
  await expect.poll(() => worker.evaluate(() => (globalThis as any).__shownPushes))
    .toEqual(['announcement', 'appointment_status', 'appointment_status'])
  await context.setOffline(false)
  await cdp.detach()
})
