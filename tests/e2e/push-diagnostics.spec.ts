import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test.use({ serviceWorkers: 'allow' })
test.skip(!process.env.NDJC_E2E_PRODUCTION, '需要正式构建以运行真实 Service Worker')

test('手机端推送诊断记录接收、跳过与展示失败', async ({ context, page }) => {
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
  await page.goto('/pwa/' + fixtureStore + '?ndjc_push_debug=1')
  await expect.poll(() => registrations.get(origin + '/')).toBeTruthy()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(() => {
    ;(globalThis as any).__failDisplay = false
    const scope = globalThis as any
    scope.registration.showNotification = async () => {
      if (scope.__failDisplay) throw new TypeError('private failure')
    }
  })
  async function deliver() {
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin, registrationId: registrations.get(origin + '/')!,
      data: JSON.stringify({ title: 'private title', body: 'private body',
        data: { store_id: fixtureStore, push_type: 'announcement' } })
    })
  }
  async function setLocalAccess(enabled: boolean) {
    await page.evaluate(({ storeId, enabled }) => new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('ndjc-notification-push-access', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('stores')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction('stores', 'readwrite')
        transaction.objectStore('stores').put({ enabled }, storeId)
        transaction.oncomplete = () => { db.close(); resolve() }
        transaction.onerror = () => { db.close(); reject(transaction.error) }
      }
    }), { storeId: fixtureStore, enabled })
  }
  await setLocalAccess(true)
  await deliver()
  const report = page.getByLabel('Push diagnostic report')
  async function reportText() {
    await page.getByRole('button', { name: 'Refresh' }).click()
    return report.inputValue()
  }
  await expect.poll(reportText).toContain('display-request-accepted')
  await setLocalAccess(false)
  await deliver()
  await expect.poll(reportText).toContain('notifications-disabled')
  await setLocalAccess(true)
  await worker.evaluate(() => { (globalThis as any).__failDisplay = true })
  await deliver()
  await expect.poll(reportText).toContain('display-failed')
  const text = await report.inputValue()
  expect(text).toContain('Active Service Worker: ndjc-pwa-')
  expect(text).toContain('TypeError')
  expect(text).not.toContain('private title')
  expect(text).not.toContain('private body')
  expect(text).not.toContain('private failure')
  await page.reload()
  await expect(page.getByLabel('Push diagnostic report')).toHaveValue(/display-failed/)
  await cdp.detach()
})
