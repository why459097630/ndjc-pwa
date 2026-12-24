import { test, expect } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import { readFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import type { AddressInfo } from 'node:net'

test.use({ serviceWorkers: 'allow' })

let server: Server
let origin: string
let version: number
let navigationGate: Promise<void> | undefined
let releaseNavigation: (() => void) | undefined
let assetHits: number
let networkDown: boolean

test.beforeEach(async () => {
  version = 1
  navigationGate = undefined
  releaseNavigation = undefined
  assetHits = 0
  networkDown = false
  const worker = readFileSync('public/sw.js', 'utf8')
  server = createServer((req, res) => {
    if (networkDown) { req.socket.destroy(); return }
    const path = new URL(req.url || '/', 'http://localhost').pathname
    res.setHeader('Cache-Control', 'no-store')
    if (path === '/_next/static/chunks/test.js') {
      assetHits++
      res.setHeader('Content-Type', 'application/javascript')
      res.end('/* immutable asset */')
      return
    }
    if (path === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript')
      res.end(worker.replace(/const NDJC_SW_VERSION = '[^']+'/, "const NDJC_SW_VERSION = 'ndjc-pwa-test-" + version + "'"))
      return
    }
    if (path === '/offline.html' || /^\/icons\/[\w/.-]+$/.test(path)) {
      try {
        res.setHeader('Content-Type', ({ '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml' } as Record<string, string>)[extname(path)] || 'application/octet-stream')
        res.end(readFileSync(join('public', path)))
      } catch { res.writeHead(404).end() }
      return
    }
    res.setHeader('Content-Type', 'text/html')
    const send = () => res.end('<!doctype html><title>Test store</title><h1>Store page</h1>')
    if (navigationGate) void navigationGate.then(send)
    else send()
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})

test.afterEach(async () => {
  if (server) await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
    server.closeAllConnections()
  })
})

async function install(page: import('@playwright/test').Page) {
  await page.goto(origin + '/pwa/test')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
}

test('真实工作线程离线打开已访问页面和离线提示 @PWA-02', async ({ page, context }) => {
  await install(page)
  await page.goto(origin + '/pwa/test')
  await expect(page.getByRole('heading', { name: 'Store page' })).toBeVisible()
  networkDown = true
  await context.setOffline(true)
  await page.goto(origin + '/pwa/test')
  await expect(page.getByRole('heading', { name: 'Store page' })).toBeVisible()
  await page.goto(origin + '/pwa/uncached')
  await expect(page.getByText(/offline/i).first()).toBeVisible()
  await context.setOffline(false)
})

test('新工作线程等待确认后激活并清理旧缓存 @PWA-03', async ({ page }) => {
  await install(page)
  version = 2
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) throw new Error('Missing registration')
    await registration.update()
  })
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true)
  const before = await page.evaluate(() => caches.keys())
  expect(before.some(key => key.startsWith('ndjc-pwa-test-1'))).toBeTruthy()
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.waiting) throw new Error('Missing waiting worker')
    await new Promise<void>(resolve => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
      registration.waiting!.postMessage({ type: 'NDJC_SKIP_WAITING' })
    })
  })
  await expect.poll(async () => (await page.evaluate(() => caches.keys())).some(key => key.startsWith('ndjc-pwa-test-1'))).toBe(false)
  expect((await page.evaluate(() => caches.keys())).some(key => key.startsWith('ndjc-pwa-test-2'))).toBeTruthy()
})

test('弱网优先显示已缓存页面，静态资源复用缓存', async ({ page }) => {
  await install(page)
  await page.goto(origin + '/pwa/test')
  await expect.poll(() => page.evaluate(async () => {
    const keys = await caches.keys()
    const name = keys.find(key => key.endsWith('-navigation'))
    return Boolean(name && await (await caches.open(name)).match(location.href))
  })).toBe(true)
  const asset = origin + '/_next/static/chunks/test.js'
  await page.evaluate(url => fetch(url).then(r => r.text()), asset)
  await expect.poll(() => page.evaluate(async url => {
    const keys = await caches.keys()
    const name = keys.find(key => key.endsWith('-static'))
    return Boolean(name && await (await caches.open(name)).match(url))
  }, asset)).toBe(true)
  await page.evaluate(url => fetch(url).then(r => r.text()), asset)
  expect(assetHits).toBe(1)
  navigationGate = new Promise<void>(resolve => { releaseNavigation = resolve })
  try {
    await page.goto(origin + '/pwa/test', { timeout: 10000 })
    await expect(page.getByRole('heading', { name: 'Store page' })).toBeVisible()
  } finally {
    releaseNavigation?.()
    navigationGate = undefined
  }
})

test('商家退出后工作线程拒绝私密通知且其他商户不受影响 @PWA-05', async ({ page, context }) => {
  const ts = await import('typescript')
  const source = readFileSync('src/features/feature-showcase-web/push/merchantPushAccess.ts', 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  await install(page)
  await page.addScriptTag({ content: `(() => { const exports = {}; ${compiled}; window.ndjcTestAccess = exports; })()` })
  const setAccess = (store: string, mode: string) => page.evaluate(async ({ store, mode }) => {
    const access = (window as unknown as { ndjcTestAccess: {
      setMerchantPushAccess: (id: string, mode: string) => Promise<boolean>
    } }).ndjcTestAccess
    return access.setMerchantPushAccess(store, mode)
  }, { store, mode })
  const worker = context.serviceWorkers()[0]
  const allowed = (store: string) => worker.evaluate(async id => {
    const scope = globalThis as unknown as { ndjcHasMerchantPushAccess: (p: object) => Promise<boolean> }
    return scope.ndjcHasMerchantPushAccess({ type: 'chat_message', store_id: id, open_as: 'merchant' })
  }, store)
  expect(await allowed('store-a')).toBe(false)
  expect(await setAccess('store-a', 'initialize')).toBe(true)
  expect(await setAccess('store-b', 'enable')).toBe(true)
  expect(await allowed('store-a')).toBe(true)
  expect(await setAccess('store-a', 'disable')).toBe(true)
  expect(await setAccess('store-a', 'initialize')).toBe(true)
  expect(await allowed('store-a')).toBe(false)
  expect(await allowed('store-b')).toBe(true)
  expect(await setAccess('store-a', 'enable')).toBe(true)
  expect(await allowed('store-a')).toBe(true)
})

test('聊天通知仅在同角色同会话可见时静默', async ({ page, context }) => {
  await install(page)
  const worker = context.serviceWorkers()[0]
  const result = await worker.evaluate(() => {
    const sw = globalThis as unknown as {
      ndjcRememberChatVisibility: (id: string, payload: object) => void
      ndjcShouldSuppressVisibleChatNotification: (payload: object) => boolean
    }
    sw.ndjcRememberChatVisibility('window-a', {
      visible: true, conversation_id: 'c1', chat_role: 'merchant'
    })
    const base = { type: 'chat_message', conversation_id: 'c1' }
    return [
      sw.ndjcShouldSuppressVisibleChatNotification({ ...base, open_as: 'merchant' }),
      sw.ndjcShouldSuppressVisibleChatNotification({ ...base, open_as: 'client' }),
      sw.ndjcShouldSuppressVisibleChatNotification({ ...base, conversation_id: 'c2', open_as: 'merchant' })
    ]
  })
  expect(result).toEqual([true, false, false])
})

test('通知点击等待页面确认，页面无响应时使用目标地址', async ({ page, context }) => {
  await install(page)
  const worker = context.serviceWorkers()[0]
  const result = await worker.evaluate(async () => {
    const sw = globalThis as unknown as {
      ndjcFocusAnnouncementClient: (client: object, route: string, payload: object) => Promise<unknown>
    }
    let navigations = 0
    let focuses = 0
    const target = { focus: async () => { focuses++; return target } }
    const client = {
      postMessage: (_message: unknown, ports: MessagePort[]) => ports[0].postMessage('received'),
      navigate: async () => { navigations++; return target },
      focus: target.focus
    }
    await sw.ndjcFocusAnnouncementClient(client, '/pwa/store?push_type=chat_message', {})
    const first = [navigations, focuses]
    await sw.ndjcFocusAnnouncementClient({ ...client, postMessage: () => {} }, '/pwa/store', {})
    return { first, second: [navigations, focuses] }
  })
  expect(result).toEqual({ first: [0, 1], second: [1, 2] })
})

test('通知通过真实窗口确认，未确认时导航到安全目标 @PWA-06', async ({ page, context }) => {
  const ts = await import('typescript')
  const source = readFileSync('src/pwa/pushRouter.ts', 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  await install(page)
  await page.addScriptTag({ content: `(() => {
    const exports = {};
    ${compiled}
    window.ndjcRemovePushListener = exports.installPushRouteListener();
    exports.subscribePushRoute(payload => { window.ndjcReceivedPush = payload; });
  })()` })
  const worker = context.serviceWorkers()[0]
  const routePush = () => worker.evaluate(async () => {
    const sw = globalThis as unknown as {
      clients: { matchAll: (options: object) => Promise<Array<{
        url: string; postMessage: (...args: unknown[]) => void; navigate: (url: string) => Promise<unknown>
      }>> }
      ndjcRouteForPushPayload: (payload: object) => string
      appendPushPayloadToRoute: (route: string, payload: object) => string
      ndjcFocusAnnouncementClient: (client: object, route: string, payload: object) => Promise<unknown>
    }
    const payload = { type: 'announcement', store_id: 'test', announcement_id: 'ann-1',
      open_as: 'client', url: 'https://evil.example/pwa/other' }
    const client = (await sw.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .find(item => new URL(item.url).pathname === '/pwa/test')
    if (!client) throw new Error('Missing test window')
    const route = sw.appendPushPayloadToRoute(sw.ndjcRouteForPushPayload(payload), payload)
    await sw.ndjcFocusAnnouncementClient({
      postMessage: (...args: unknown[]) => client.postMessage(...args),
      navigate: async (url: string) => {
        await client.navigate(url)
        return { focus: async () => undefined }
      },
      focus: async () => undefined
    }, route, payload)
  })
  await routePush()
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { ndjcReceivedPush?: { announcement_id: string } }).ndjcReceivedPush?.announcement_id)).toBe('ann-1')
  expect(new URL(page.url()).pathname).toBe('/pwa/test')
  await page.evaluate(() => (window as unknown as { ndjcRemovePushListener: () => void }).ndjcRemovePushListener())
  await routePush()
  await page.waitForURL(url => url.pathname === '/pwa/test' && url.searchParams.get('announcement_id') === 'ann-1')
  expect(new URL(page.url()).origin).toBe(origin)
})

test('聊天静默需要真实可见窗口，后台或已关闭窗口恢复推送', async ({ page, context }) => {
  await install(page)
  const worker = context.serviceWorkers()[0]
  const result = await worker.evaluate(async () => {
    const sw = globalThis as unknown as {
      clients: { matchAll: (options: object) => Promise<{ id: string; visibilityState: string }[]> }
      ndjcRememberChatVisibility: (id: string, payload: object) => void
      ndjcHasVisibleChatWindow: (payload: object) => Promise<boolean>
    }
    const payload = { type: 'chat_message', conversation_id: 'c-visible', open_as: 'client' }
    const state = { visible: true, conversation_id: 'c-visible', chat_role: 'client' }
    sw.ndjcRememberChatVisibility('closed-window', state)
    const closed = await sw.ndjcHasVisibleChatWindow(payload)
    const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const client = windows.find(w => w.visibilityState === 'visible')
    if (!client) return { closed, visible: false, otherRole: false }
    sw.ndjcRememberChatVisibility(client.id, state)
    return { closed, visible: await sw.ndjcHasVisibleChatWindow(payload),
      otherRole: await sw.ndjcHasVisibleChatWindow({ ...payload, open_as: 'merchant' }) }
  })
  expect(result).toEqual({ closed: false, visible: true, otherRole: false })
})

