const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

function worker() {
  const listeners = new Map(), stores = new Map(), opened = [], deleted = [], shown = [], grants = new Map()
  const key = request => typeof request === 'string' ? request : request.url
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const entries = stores.get(name)
      return { async match(r) { return entries.get(key(r)) }, async put(r, v) { entries.set(key(r), v) },
        async addAll(urls) { for (const url of urls) entries.set(url, { url }) } }
    },
    async keys() { return [...stores.keys()] },
    async delete(name) { deleted.push(name); return stores.delete(name) }
  }
  const clients = { claim: async () => {}, matchAll: async () => [],
    openWindow: async url => { opened.push(url) } }
  const self = { location: { origin: 'https://app.example' }, clients,
    addEventListener: (name, fn) => listeners.set(name, fn), registration: { unregister: async () => {}, showNotification: async (title, options) => { shown.push({ title, options }) } } }
  let network = async () => { throw new Error('offline') }
  const indexedDB = { open() {
    const request = {}
    queueMicrotask(() => {
      request.result = { close() {}, transaction() { return {
        objectStore() { return { get(key) {
          const read = {}
          queueMicrotask(() => { read.result = grants.get(key); read.onsuccess() })
          return read
        } } }
      } } }
      request.onsuccess()
    })
    return request
  } }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), {
    self, caches, indexedDB, URL, Response, fetch: (...args) => network(...args), setTimeout, clearTimeout
  })
  return { listeners, caches, stores, opened, deleted, shown, grants, setNetwork(fn) { network = fn } }
}

test('offline navigation uses cached page or offline shell and excludes API @PWA-02', async () => {
  const w = worker()
  let install
  w.listeners.get('install')({ waitUntil(p) { install = p } })
  await install
  const fetchEvent = request => {
    let response
    w.listeners.get('fetch')({ request, respondWith(p) { response = p }, waitUntil() {} })
    return response
  }
  assert.equal(fetchEvent({ method: 'POST', url: 'https://app.example/api/private' }), undefined)
  assert.equal(fetchEvent({ method: 'GET', url: 'https://app.example/rest/v1/private', mode: 'navigate' }), undefined)
  assert.equal(fetchEvent({ method: 'GET', url: 'https://other.example/pwa/a', mode: 'navigate' }), undefined)
  assert.equal((await fetchEvent({ method: 'GET', url: 'https://app.example/pwa/a', mode: 'navigate' })).url, '/offline.html')
  const version = fs.readFileSync('public/sw.js', 'utf8').match(/const NDJC_SW_VERSION = '([^']+)'/)[1]
  const navigationName = version + '-navigation'
  const cache = await w.caches.open(navigationName)
  const request = { method: 'GET', url: 'https://app.example/pwa/a', mode: 'navigate' }
  await cache.put(request, { cached: true })
  assert.equal((await fetchEvent(request)).cached, true)
})

test('activation removes only outdated NDJC caches @PWA-03', async () => {
  const w = worker()
  await w.caches.open('ndjc-pwa-old-static')
  await w.caches.open('another-app-cache')
  let install, activate
  w.listeners.get('install')({ waitUntil(p) { install = p } })
  await install
  w.listeners.get('activate')({ waitUntil(p) { activate = p } })
  await activate
  assert.deepEqual(w.deleted, ['ndjc-pwa-old-static'])
  assert.ok(w.stores.has('another-app-cache'))
})

test('notification click opens the matching store route @PWA-06', async () => {
  const w = worker()
  let closed = false, work
  w.listeners.get('notificationclick')({
    notification: { data: { type: 'announcement', store_id: 'store-a', announcement_id: 'news-a' },
      close() { closed = true } },
    waitUntil(p) { work = p }
  })
  await work
  assert.equal(closed, true)
  assert.equal(w.opened.length, 1)
  const url = new URL(w.opened[0], 'https://app.example')
  assert.equal(url.pathname, '/pwa/store-a')
  assert.match(url.search, /announcement/)
})

test('update callback waits for user activation and sends the activation message @PWA-03', async () => {
  const ts = require('typescript')
  const source = fs.readFileSync('src/pwa/registerServiceWorker.ts', 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const messages = [], callbacks = [], events = {}
  const registration = {
    waiting: { postMessage(message) { messages.push(message) } },
    addEventListener(name, fn) { events[name] = fn }
  }
  const exports = {}
  const indexedDB = { open() {
    const request = {}
    queueMicrotask(() => {
      request.result = { close() {}, transaction() { return {
        objectStore() { return { get(key) {
          const read = {}
          queueMicrotask(() => { read.result = grants.get(key); read.onsuccess() })
          return read
        } } }
      } } }
      request.onsuccess()
    })
    return request
  } }
  vm.runInNewContext(js, { exports, window: {}, navigator: { serviceWorker: {
    controller: {}, register: async () => registration, getRegistration: async () => registration
  } } })
  assert.equal(await exports.registerServiceWorker({ onUpdateAvailable: r => callbacks.push(r) }), registration)
  assert.equal(callbacks.length, 1)
  assert.equal(messages.length, 0)
  assert.equal(exports.activateWaitingServiceWorker(registration), true)
  assert.equal(messages[0].type, 'NDJC_SKIP_WAITING')
  assert.equal(typeof events.updatefound, 'function')
})

test('private notification routes retain audience and reject external destinations @PWA-06', async () => {
  const w = worker()
  w.grants.set('store-a', true)
  let work
  w.listeners.get('notificationclick')({ notification: { data: {
    type: 'chat_message', store_id: 'store-a', conversation_id: 'conversation-a',
    target_audience: 'chat_merchant', open_as: 'merchant', url: 'https://evil.example/pwa/store-b'
  }, close() {} }, waitUntil(p) { work = p } })
  await work
  const url = new URL(w.opened[0], 'https://app.example')
  assert.equal(url.origin, 'https://app.example')
  assert.equal(url.pathname, '/pwa/store-a')
  assert.equal(url.searchParams.get('open_as'), 'merchant')
  assert.equal(url.searchParams.get('conversation_id'), 'conversation-a')
})

test('private pushes and clicks respect store-specific local access after logout @PWA-05 @PWA-06', async () => {
  const w = worker()
  const payload = { type: 'chat_message', store_id: 'store-a', open_as: 'merchant', target_audience: 'chat_merchant' }
  async function push(data) {
    let work
    w.listeners.get('push')({ data: { text: () => JSON.stringify(data) }, waitUntil(p) { work = p } })
    await work
  }
  async function click(data) {
    let work
    w.listeners.get('notificationclick')({ notification: { data, close() {} }, waitUntil(p) { work = p } })
    await work
  }
  w.grants.set('store-a', true)
  await push(payload)
  assert.equal(w.shown.length, 1)
  w.grants.set('store-a', false)
  w.grants.set('store-b', true)
  await push(payload)
  await click(payload)
  await push({ type: 'appointment_status', store_id: 'store-a', open_as: 'merchant' })
  await push({ type: 'chat_message', store_id: 'store-a' })
  assert.equal(w.shown.length, 1)
  assert.equal(w.opened.length, 0)
  await push({ type: 'announcement', store_id: 'store-a', open_as: 'client' })
  await push({ type: 'chat_message', store_id: 'store-a', open_as: 'client', target_audience: 'chat_client' })
  assert.equal(w.shown.length, 3)
  w.grants.set('store-a', true)
  await click(payload)
  assert.equal(w.opened.length, 1)
})

test('navigation returns network response before cache write and tolerates write failure', async () => {
  const w = worker()
  const version = fs.readFileSync('public/sw.js', 'utf8').match(/const NDJC_SW_VERSION = '([^']+)'/)[1]
  const cache = await w.caches.open(version + '-navigation')
  let release, started = false, lifetime
  const gate = new Promise(resolve => { release = resolve })
  w.caches.open = async name => name.endsWith('-navigation') ? {
    match: cache.match,
    async put() { started = true; await gate; throw Error('storage full') }
  } : cache
  const response = { status: 200, type: 'basic', headers: { get: () => 'text/html' }, clone() { return { ...this } } }
  w.setNetwork(async () => response)
  let result
  w.listeners.get('fetch')({
    request: { method: 'GET', url: 'https://app.example/pwa/a', mode: 'navigate' },
    respondWith(p) { result = p }, waitUntil(p) { lifetime = p }
  })
  assert.equal(await result, response)
  assert.equal(started, true)
  release()
  await lifetime
})

test('Next static assets use cached content without a network request', async () => {
  const w = worker()
  const version = fs.readFileSync('public/sw.js', 'utf8').match(/const NDJC_SW_VERSION = '([^']+)'/)[1]
  const cache = await w.caches.open(version + '-static')
  const request = { method: 'GET', url: 'https://app.example/_next/static/chunks/abc.js' }
  await cache.put(request, { cached: true })
  let network = 0, result, lifetime
  w.setNetwork(async () => { network++; throw Error('unexpected') })
  w.listeners.get('fetch')({ request, respondWith(p) { result = p }, waitUntil(p) { lifetime = p } })
  assert.equal((await result).cached, true)
  await lifetime
  assert.equal(network, 0)
})
