const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { MessageChannel } = require('node:worker_threads')

test('announcement click acknowledges a ready client and navigates an unready one @NEWS-04', async () => {
  const source = fs.readFileSync('public/sw.js', 'utf8')
  const part = source.slice(source.indexOf('function ndjcFocusAnnouncementClient('),
    source.indexOf("self.addEventListener('notificationclick'", source.indexOf('function ndjcFocusAnnouncementClient(')))
  const focus = vm.runInNewContext(part + '; ndjcFocusAnnouncementClient', {
    MessageChannel, URL, self: { location: { origin: 'https://example.com' } },
    setTimeout: fn => setTimeout(fn, 500), clearTimeout,
    ndjcBuildPushRouteMessage: () => ({ type: 'NDJC_PUSH_ROUTE' })
  })
  let navigated = 0
  let focused = 0
  const target = { focus: async () => { focused++; return target } }
  const ready = {
    postMessage: (_message, ports) => ports[0].postMessage('received'),
    focus: target.focus,
    navigate: async () => { navigated++; return target }
  }
  await focus(ready, '/pwa/store?push_type=announcement', {})
  assert.equal(navigated, 0)
  const unready = {
    postMessage: () => {},
    focus: target.focus,
    navigate: async url => {
      assert.equal(url, 'https://example.com/pwa/store?push_type=announcement')
      navigated++; return target
    }
  }
  await focus(unready, '/pwa/store?push_type=announcement', {})
  assert.equal(navigated, 1)
  assert.equal(focused, 2)
})

test('activity preferences are isolated by store and legacy opt-in is not assumed', async () => {
  const compiled = '.cache/ndjc-catalog-tests/src/features/feature-showcase-web/push/announcementNotificationPreference.js'
  if (!fs.existsSync(compiled)) require('node:child_process').execFileSync(process.execPath, ['scripts/compile-test-typescript.mjs'])
  const preference = require('../../' + compiled)
  const values = new Map([['ndjc_notification_opt_in_enabled', '1']])
  const original = global.window
  const target = new EventTarget()
  target.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  }
  global.window = target
  try {
    assert.equal(preference.readAnnouncementNotificationPreference('a'), null)
    let changes = 0
    const unsubscribe = preference.subscribeAnnouncementNotificationPreference('a', () => changes++)
    preference.saveAnnouncementNotificationPreference('a', true)
    assert.equal(preference.readAnnouncementNotificationPreference('a'), true)
    assert.equal(preference.readAnnouncementNotificationPreference('b'), null)
    preference.saveAnnouncementNotificationPreference('a', false)
    assert.equal(preference.readAnnouncementNotificationPreference('a'), false)
    assert.equal(changes, 2)
    unsubscribe()
  } finally { global.window = original }
})
