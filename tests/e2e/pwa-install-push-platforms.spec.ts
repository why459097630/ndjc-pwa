import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

type PushTestState = { permission: NotificationPermission; next: NotificationPermission; requests: number }
type TestWindow = Window & { __pushTest: PushTestState; __installCalls: number }

async function mockPlatform(page: Page, platform: 'ios' | 'mac' | 'windows' | 'android') {
  await page.addInitScript(({ platform }) => {
    const w = window as unknown as TestWindow
    w.__pushTest = { permission: sessionStorage.getItem('test-permission-granted') === '1' ? 'granted' : 'default',
      next: 'granted', requests: 0 }
    w.__installCalls = 0
    if (platform === 'ios') {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'iPhone Safari' })
      Object.defineProperty(navigator, 'platform', { configurable: true, value: 'iPhone' })
      Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => sessionStorage.getItem('test-standalone') === '1' })
    } else if (platform === 'mac') {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Macintosh Safari' })
      Object.defineProperty(navigator, 'platform', { configurable: true, value: 'MacIntel' })
    } else if (platform === 'android') {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Android Chrome Safari' })
      Object.defineProperty(navigator, 'platform', { configurable: true, value: 'Linux armv8l' })
    } else {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Windows Chrome Safari' })
      Object.defineProperty(navigator, 'platform', { configurable: true, value: 'Win32' })
    }
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => w.__pushTest.permission })
    Notification.requestPermission = async () => {
      w.__pushTest.requests++
      w.__pushTest.permission = w.__pushTest.next
      return w.__pushTest.permission
    }
    const subscription = {
      options: { applicationServerKey: null },
      toJSON: () => ({ endpoint: 'https://push.example.test/sub', keys: { p256dh: 'key', auth: 'auth' } })
    }
    const registration = {
      active: {}, waiting: null, installing: null, addEventListener() {},
      update: async () => undefined,
      pushManager: { getSubscription: async () => null, subscribe: async () => subscription }
    }
    const worker = Object.assign(new EventTarget(), {
      controller: null, ready: Promise.resolve(registration),
      getRegistration: async () => registration, register: async () => registration
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker })
    Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} })
  }, { platform })
}

async function capturePush(context: BrowserContext) {
  const writes: Record<string, unknown>[] = []
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    const body = route.request().postDataJSON()
    if (body.action === 'register_push_device') writes.push(body)
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"ok":true}' })
  })
  return writes
}

test('iOS 从浏览器安装引导到主屏幕授权', async ({ context, page }) => {
  await installBusinessFixture(context)
  const writes = await capturePush(context)
  await mockPlatform(page, 'ios')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText('Add to Home Screen', { exact: true })).toBeVisible()
  await expect(page.getByText(/Open the new icon to enable notifications/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Push notifications', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(0)
  await page.evaluate(() => sessionStorage.setItem('test-standalone', '1'))
  await page.reload()
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText('Add to Home Screen', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect.poll(() => writes.map(w => w.audience).sort()).toEqual(['announcement_subscriber', 'appointment_client'])
  await expect(page.getByRole('button', { name: 'Close app setup' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(1)
})

test('Mac Safari 显示程序坞说明且不主动请求通知', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPlatform(page, 'mac')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText('Add to Dock', { exact: true })).toBeVisible()
  await expect(page.getByText(/File → Add to Dock/)).toBeVisible()
  await page.getByRole('button', { name: 'Close app setup' }).click()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(0)
})

test('Windows 安装提示一次使用，取消后显示菜单引导', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPlatform(page, 'windows')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText(/In Chrome, look for Install app/)).toBeVisible()
  const installCard = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Install app' }) })
  const icon = installCard.locator('[aria-hidden="true"]').first()
  const description = installCard.getByText(/In Chrome, look for Install app/)
  const iconBox = await icon.boundingBox()
  const descriptionBox = await description.boundingBox()
  expect(iconBox).not.toBeNull()
  expect(descriptionBox).not.toBeNull()
  expect(Math.abs(descriptionBox!.x - iconBox!.x)).toBeLessThanOrEqual(1)
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { (window as unknown as TestWindow).__installCalls++ },
      userChoice: Promise.resolve({ outcome: 'dismissed' })
    })
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText(/In Chrome, look for Install app/)).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__installCalls)).toBe(1)
})

test('商家主动开启通知后共用订阅登记商家和游客受众', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.chat_conversations.push({ store_id: fixtureStore, client_id: defaultGuestId,
    conversation_id: 'cloud:' + fixtureStore + ':' + defaultGuestId, customer_seq: 1 })
  await mockPlatform(page, 'windows')
  const merchantWrites: Record<string, unknown>[] = []
  await context.route('https://ndjc-test.invalid/rest/v1/push_devices*', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    if (route.request().method() === 'POST') merchantWrites.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, headers, body: '' })
  })
  const customerWrites = await capturePush(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(0)
  expect(merchantWrites).toHaveLength(0)
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect.poll(() => merchantWrites.map(w => w.audience).sort()).toEqual(['appointment_merchant', 'chat_merchant'])
  await expect.poll(() => customerWrites.filter(w => w.action === 'register_push_device').map(w => w.audience))
    .toContain('appointment_client')
  await expect.poll(() => customerWrites.map(w => w.audience)).toContain('chat_client')
  await expect.poll(() => customerWrites.map(w => w.audience)).toContain('announcement_subscriber')
  const guestBooking = customerWrites.find(w => w.audience === 'appointment_client')
  expect(guestBooking?.client_id).toBeTruthy()
  const guestChat = customerWrites.find(w => w.audience === 'chat_client')
  expect(guestChat?.token).toBe(guestBooking?.token)
  expect(guestChat?.device_install_id).toBe(guestBooking?.device_install_id)
  expect(guestChat?.client_id).toBe(guestBooking?.client_id)
  const guestAnnouncement = customerWrites.find(w => w.audience === 'announcement_subscriber')
  expect(guestAnnouncement?.token).toBe(guestBooking?.token)
  expect(guestAnnouncement?.client_id).toBe(guestBooking?.client_id)
  expect(merchantWrites.every(w => w.token === guestBooking?.token && w.device_install_id === guestBooking?.device_install_id)).toBe(true)
  await expect(page.getByText('Enable notifications to receive chat, booking, and announcement updates.')).toBeVisible()
  const closeSetup = page.getByRole('button', { name: 'Close app setup' })
  if (await closeSetup.isVisible()) await closeSetup.click()
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(customerWrites.some(w => w.action === 'unregister_push_device')).toBe(false)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Guest after sign out')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.some(m => m.plain_text === 'Guest after sign out')).toBe(true)
  expect(f.data.chat_messages.find(m => m.plain_text === 'Guest after sign out')?.client_id).toBe(guestBooking?.client_id)
})

test('商家开启通知保留游客已关闭的公告偏好', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPlatform(page, 'windows')
  await page.addInitScript(store => {
    localStorage.setItem('ndjc_announcement_notifications:' + encodeURIComponent(store), '0')
  }, fixtureStore)
  const writes = await capturePush(context)
  await context.route('https://ndjc-test.invalid/rest/v1/push_devices*', route => route.fulfill({
    status: 201, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST,OPTIONS' }, body: ''
  }))
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect(page.getByText('Enable notifications to receive chat, booking, and announcement updates.')).toBeVisible()
  await expect.poll(() => writes.some(w => w.audience === 'appointment_client')).toBe(true)
  expect(writes.some(w => w.audience === 'announcement_subscriber')).toBe(false)
})

test('Android 安装引导与主动授权后按门店恢复订阅', async ({ context, page }) => {
  await installBusinessFixture(context)
  const writes = await capturePush(context)
  await mockPlatform(page, 'android')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText(/Open your browser menu and choose Install app/)).toBeVisible()
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect.poll(() => writes.filter(w => w.action === 'register_push_device').length).toBe(2)
  await page.evaluate(() => sessionStorage.setItem('test-permission-granted', '1'))
  await page.reload()
  await expect.poll(() => writes.filter(w => w.action === 'register_push_device').length).toBeGreaterThan(2)
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(0)
})

test('订阅部分失败显示重试，重试成功后显示开启', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPlatform(page, 'windows')
  let failAnnouncement = true
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    const body = route.request().postDataJSON()
    const fail = failAnnouncement && body.audience === 'announcement_subscriber'
    return route.fulfill({ status: fail ? 503 : 200, headers, contentType: 'application/json', body: fail ? '{"error":"offline"}' : '{"ok":true}' })
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await page.getByRole('button', { name: 'Push notifications', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  failAnnouncement = false
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Close app setup' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as TestWindow).__pushTest.requests)).toBe(1)
})
