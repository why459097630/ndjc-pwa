import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('拒绝后引导系统设置，权限恢复后可主动重新开启', async ({ context, page }) => {
  await installBusinessFixture(context)
  const registrations: Record<string, unknown>[] = []
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    registrations.push(route.request().postDataJSON())
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"ok":true}' })
  })
  await page.addInitScript(() => {
    const state = window as unknown as { permissionForTest: NotificationPermission; requestsForTest: number }
    state.permissionForTest = 'default'
    state.requestsForTest = 0
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => state.permissionForTest })
    Notification.requestPermission = async () => {
      state.requestsForTest++
      state.permissionForTest = state.requestsForTest === 1 ? 'denied' : 'granted'
      return state.permissionForTest
    }
    const subscription = { options: { applicationServerKey: null }, toJSON: () => ({
      endpoint: 'https://push.example.test/subscription', keys: { p256dh: 'test-key', auth: 'test-auth' }
    }) }
    const registration = { active: {}, waiting: null, installing: null, addEventListener() {}, update: async () => undefined,
      pushManager: { getSubscription: async () => null, subscribe: async () => subscription } }
    Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: Object.assign(new EventTarget(), {
      controller: null, ready: Promise.resolve(registration),
      getRegistration: async () => registration, register: async () => registration
    }) })
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect(page.getByText('Blocked', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
  expect(registrations).toHaveLength(0)
  await page.evaluate(() => {
    (window as unknown as { permissionForTest: NotificationPermission }).permissionForTest = 'default'
    window.dispatchEvent(new Event('focus'))
  })
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect.poll(() => registrations.filter(r => r.action === 'register_push_device').map(r => r.audience).sort())
    .toEqual(['announcement_subscriber', 'appointment_client'])
  expect(await page.evaluate(() => (window as unknown as { requestsForTest: number }).requestsForTest)).toBe(2)
})
