import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST,OPTIONS'
}

async function mockPush(context: BrowserContext) {
  await context.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { configurable: true, value: 'granted' })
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
  })
  const registered = new Set<string>()
  const requests: string[] = []
  let failCleanup = false
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    const body = route.request().postDataJSON() as { action: string; audience: string }
    requests.push(body.action + ':' + body.audience)
    if (body.action === 'register_push_device') registered.add(body.audience)
    if (body.action === 'unregister_push_device') registered.delete(body.audience)
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"ok":true}' })
  })
  await context.route('https://ndjc-test.invalid/rest/v1/rpc/ndjc_disable_guest_device_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    if (failCleanup) return route.fulfill({ status: 503, headers, contentType: 'application/json', body: '{"message":"offline"}' })
    registered.delete('chat_client')
    registered.delete('appointment_client')
    registered.delete('announcement_subscriber')
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '3' })
  })
  await context.route('https://ndjc-test.invalid/rest/v1/rpc/ndjc_disable_guest_announcement_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    registered.delete('announcement_subscriber')
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '1' })
  })
  return { registered, requests, setFailCleanup: (value: boolean) => { failCleanup = value } }
}

const master = (page: Page) => page.getByRole('button', { name: 'Push notifications', exact: true })
const activity = (page: Page) => page.getByRole('button', { name: 'Update notifications', exact: true })
const setup = async (page: Page) => {
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Open app setup' }).click()
}

test('通知总开关控制全部推送，公告偏好恢复且红点独立', async ({ context, page }) => {
  await installBusinessFixture(context)
  const push = await mockPush(context)
  await setup(page)
  const description = page.getByText('Enable notifications to receive chat, booking, and announcement updates.', { exact: true })
  await expect(description).toBeVisible()
  const initialHeight = (await description.boundingBox())!.height
  await expect(master(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(activity(page)).toBeDisabled()
  await expect(description).toBeVisible()
  expect((await description.boundingBox())!.height).toBe(initialHeight)
  await master(page).click()
  await expect.poll(() => [...push.registered].sort()).toEqual(['announcement_subscriber', 'appointment_client'])
  await expect(activity(page)).toBeEnabled()
  await expect(description).toBeVisible()
  expect((await description.boundingBox())!.height).toBe(initialHeight)
  await activity(page).click()
  await expect.poll(() => [...push.registered]).toEqual(['appointment_client'])
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await master(page).click()
  await expect.poll(() => push.registered.size).toBe(0)
  await expect(activity(page)).toBeDisabled()
  await master(page).click()
  await expect.poll(() => [...push.registered]).toEqual(['appointment_client'])
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(master(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await master(page).click()
  await expect.poll(() => push.registered.size).toBe(0)
  await page.getByRole('button', { name: 'Close app setup' }).click()
  const updates = page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates', exact: true })
  await expect(updates.locator('.ndjc-bottom-tab-dot')).toHaveCount(1)
  await updates.click()
  await expect(page.getByText('Test announcement body')).toBeVisible()
  await expect(activity(page)).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  await expect(updates.locator('.ndjc-bottom-tab-dot')).toHaveCount(0)
})

test('关闭失败保留待同步状态，重试后清除设备订阅且跨页保持关闭', async ({ context, page }) => {
  await installBusinessFixture(context)
  const push = await mockPush(context)
  await setup(page)
  await master(page).click()
  await expect.poll(() => push.registered.size).toBe(2)
  push.setFailCleanup(true)
  await master(page).click()
  await expect(master(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  expect(push.registered.size).toBe(2)
  push.setFailCleanup(false)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect.poll(() => push.registered.size).toBe(0)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
  const before = push.requests.filter(r => r.startsWith('register_')).length
  await page.reload()
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(master(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(activity(page)).toBeDisabled()
  expect(push.requests.filter(r => r.startsWith('register_')).length).toBe(before)
})

test('同源页面同步总通知和公告偏好', async ({ context, page }) => {
  await installBusinessFixture(context)
  const push = await mockPush(context)
  await setup(page)
  const other = await context.newPage()
  await setup(other)
  await master(page).click()
  await expect(master(other)).toHaveAttribute('aria-pressed', 'true')
  await expect(activity(other)).toBeEnabled()
  await activity(other).click()
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await master(other).click()
  await expect(master(page)).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => push.registered.size).toBe(0)
  await other.close()
})

test('正常同步期间通知容器不显示提示或改变高度', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPush(context)
  await setup(page)
  await master(page).click()
  await expect(activity(page)).toBeEnabled()
  const panel = page.getByRole('heading', { name: 'Notifications', exact: true })
    .locator('xpath=ancestor::section[1]')
  const height = (await panel.boundingBox())!.height

  for (const [rpc, toggle] of [
    ['ndjc_disable_guest_announcement_push', activity(page)],
    ['ndjc_disable_guest_device_push', master(page)]
  ] as const) {
    let release!: () => void
    let started!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const requestStarted = new Promise<void>(resolve => { started = resolve })
    await context.route('https://ndjc-test.invalid/rest/v1/rpc/' + rpc, async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
      started()
      await gate
      return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '1' })
    })
    await toggle.click()
    await requestStarted
    try {
      await expect(panel.getByRole('status')).toHaveCount(0)
      await expect(panel.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
      expect((await panel.boundingBox())!.height).toBe(height)
    } finally {
      release()
    }
    await expect(toggle).toBeEnabled()
    expect((await panel.boundingBox())!.height).toBe(height)
  }
})

test('更新通知开启失败后重试对应开关', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPush(context)
  await setup(page)
  await master(page).click()
  await expect(activity(page)).toBeEnabled()
  await activity(page).click()
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  let attempts = 0
  await context.route('https://ndjc-test.invalid/functions/v1/send_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    const body = route.request().postDataJSON() as { audience: string; action: string }
    if (body.audience === 'announcement_subscriber' && body.action === 'register_push_device') {
      attempts++
      return route.fulfill({ status: attempts === 1 ? 503 : 200, headers, contentType: 'application/json', body: '{"ok":true}' })
    }
    return route.fallback()
  })
  await activity(page).click()
  await expect(page.getByText('Update notification settings could not be updated. Please retry.')).toBeVisible()
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
  expect(attempts).toBe(2)
})

test('刷新后未完成的公告注销仍可重试同步', async ({ context, page }) => {
  await installBusinessFixture(context)
  await mockPush(context)
  await setup(page)
  await master(page).click()
  await expect(activity(page)).toBeEnabled()
  let fail = true
  await context.route('https://ndjc-test.invalid/rest/v1/rpc/ndjc_disable_guest_announcement_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    return route.fulfill({ status: fail ? 503 : 200, headers, contentType: 'application/json', body: '1' })
  })
  await activity(page).click()
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  await expect(page.getByText('Notification changes could not be synced. Please retry.')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(master(page)).toBeEnabled()
  await expect(activity(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
})

test('窄屏通知卡片使用完整宽度且开关文字不截断', async ({ context, page }) => {
  await installBusinessFixture(context)
  await setup(page)
  const panel = page.getByRole('heading', { name: 'Notifications', exact: true })
    .locator('xpath=ancestor::section[1]')
  for (const width of [280, 320, 390]) {
    await page.setViewportSize({ width, height: 740 })
    for (const [label, toggle] of [
      ['Push notifications', master(page)],
      ['Update notifications', activity(page)]
    ] as const) {
      const text = panel.getByText(label, { exact: true })
      await expect(text).toBeVisible()
      const textBox = (await text.boundingBox())!
      const toggleBox = (await toggle.boundingBox())!
      const panelBox = (await panel.boundingBox())!
      expect(textBox.x).toBeGreaterThan(panelBox.x)
      expect(textBox.x + textBox.width).toBeLessThanOrEqual(toggleBox.x)
      expect(toggleBox.x + toggleBox.width).toBeLessThan(panelBox.x + panelBox.width)
      expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
  }
})
