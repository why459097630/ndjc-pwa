import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('G-X72 通知权限恢复后注册当前商户的设备', async ({ context, page }) => {
  await installBusinessFixture(context)
  const registrations: Record<string, unknown>[] = []
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST,OPTIONS'
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    registrations.push(request.postDataJSON())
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
    const subscription = {
      toJSON: () => ({ endpoint: 'https://push.example.test/subscription', keys: { p256dh: 'test-key', auth: 'test-auth' } })
    }
    const registration = {
      active: {}, waiting: null, installing: null,
      addEventListener() {}, update: async () => undefined,
      pushManager: { getSubscription: async () => null, subscribe: async () => subscription }
    }
    Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
      controller: null, ready: Promise.resolve(registration),
      getRegistration: async () => registration, register: async () => registration,
      addEventListener() {}, removeEventListener() {}
    } })
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await page.getByRole('button', { name: 'Enable', exact: true }).click()
  await expect(page.getByText('Blocked', { exact: true }).first()).toBeVisible()
  expect(registrations).toHaveLength(0)
  await page.evaluate(() => {
    (window as unknown as { permissionForTest: NotificationPermission }).permissionForTest = 'default'
  })
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { requestsForTest: number }).requestsForTest)).toBe(2)
  await expect.poll(() => registrations.map(r => r.audience).sort()).toEqual(['announcement_subscriber', 'appointment_client'])
  expect(registrations.every(r => r.store_id === fixtureStore && String(r.token).startsWith('webpush:'))).toBeTruthy()
  expect(await page.evaluate(() => (window as unknown as { requestsForTest: number }).requestsForTest)).toBe(2)
})
