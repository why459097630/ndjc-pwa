import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'
import { runPushWorker } from '../fixtures/push-worker-harness.cjs'

test.use({ serviceWorkers: 'allow' })
test.skip(!process.env.NDJC_E2E_PRODUCTION, '需要正式构建以运行 Service Worker')

test('后台推送经过真实 worker 后在页面关闭和离线时交给 Service Worker', async ({ context, page }) => {
  await installBusinessFixture(context)
  const origin = 'http://127.0.0.1:3100'
  await context.grantPermissions(['notifications'], { origin })
  const control = await context.newPage()
  const cdp = await context.newCDPSession(control)
  const registrations = new Map<string, string>()
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: updates }) => {
    for (const item of updates) if (!item.isDeleted) registrations.set(item.scopeURL, item.registrationId)
  })
  await cdp.send('ServiceWorker.enable')
  await page.goto('/pwa/' + fixtureStore)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => registrations.get(origin + '/')).toBeTruthy()
  await control.goto('/offline.html')
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(() => {
    const scope = globalThis as any
    scope.__shown = []
    scope.__received = 0
    scope.addEventListener('push', () => scope.__received++)
    scope.registration.showNotification = async (title: string, options: any) => {
      scope.__shown.push({ title, type: options.data.push_type, store: options.data.store_id })
    }
  })
  await page.close()
  await context.setOffline(true)
  const activity = {
    token: 'allowed', store_id: fixtureStore, device_id: 'device', audience: 'chat_client',
    payload: { type: 'chat_message', push_type: 'chat_message', store_id: fixtureStore,
      conversation_id: 'conversation', message_id: 'message', open_as: 'client', target_audience: 'chat_client' }
  }
  const cases = [
    { name: 'activity_push_worker', type: 'chat_message', delivery: activity },
    { name: 'activity_push_worker', type: 'appointment_status', delivery: {
      ...activity, audience: 'appointment_client', payload: { type: 'appointment_status', push_type: 'appointment_status',
        store_id: fixtureStore, appointment_id: 'booking', open_as: 'client', target_audience: 'appointment_client',
        event_type: 'appointment_rescheduled', preferred_date: '2030-01-04', preferred_time: '11:00',
        booking_time_zone: 'UTC' }
    } },
    { name: 'announcement_push_worker', type: 'announcement', delivery: {
      token: 'allowed', store_id: fixtureStore, device_id: 'device', announcement_id: 'announcement'
    } },
    { name: 'booking_reminders', type: 'appointment_reminder', delivery: {
      token: 'allowed', store_id: fixtureStore, booking_id: 'booking', starts_at: '2030-01-04T11:00:00Z', lead_minutes: 60
    } }
  ]
  for (const [index, item] of cases.entries()) {
    const result = await runPushWorker(item.name, item.delivery)
    expect(result.sends).toHaveLength(1)
    expect(result.finishes[0].p_result).toBe('sent')
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin, registrationId: registrations.get(origin + '/')!, data: JSON.stringify(result.sends[0])
    })
    await expect.poll(() => worker.evaluate(() => (globalThis as any).__shown.length)).toBe(index + 1)
    const shown = await worker.evaluate(() => (globalThis as any).__shown.at(-1))
    expect(shown).toMatchObject({ type: item.type, store: fixtureStore })
  }
  await context.setOffline(false)
  await control.goto('/pwa/' + fixtureStore)
  await expect(control.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await cdp.detach()
})

test('推送限流重试，失效订阅只清理对应旧 token', async () => {
  const delivery = {
    token: 'allowed', store_id: fixtureStore, device_id: 'device', audience: 'chat_client',
    payload: { type: 'chat_message', store_id: fixtureStore }
  }
  const retry = await runPushWorker('activity_push_worker', delivery, 429)
  expect(retry.finishes[0]).toMatchObject({ p_result: 'retry', p_status: 429 })
  expect(retry.deletes).toHaveLength(0)
  const expired = await runPushWorker('activity_push_worker', delivery, 410)
  expect(expired.finishes[0]).toMatchObject({ p_result: 'dead', p_status: 410 })
  expect(expired.deletes).toContainEqual(['push_devices', 'store_id', fixtureStore])
  expect(expired.deletes).toContainEqual(['push_devices', 'token', 'allowed'])
  const cancelled = await runPushWorker('activity_push_worker', null)
  expect(cancelled.sends).toHaveLength(0)
  expect(cancelled.finishes[0].p_result).toBe('cancelled')
})
