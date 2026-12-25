import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  notificationDeviceAllowsPush, readNotificationDevicePreference,
  subscribeNotificationDevicePreference, updateNotificationDevicePreference
} from '../../../src/features/feature-showcase-web/push/notificationDevicePreference'
import { hasPushOptIn, savePushOptIn } from '../../../src/features/feature-showcase-web/push/pushOptInPreference'
import { saveAnnouncementNotificationPreference, readAnnouncementNotificationPreference } from '../../../src/features/feature-showcase-web/push/announcementNotificationPreference'

test('device notification preference isolates stores and blocks background opt-in when off', () => {
  const values = new Map<string, string>()
  const target = new EventTarget()
  const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v) }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: Object.assign(target, { localStorage: storage }) })
  try {
    let updates = 0
    const unsubscribe = subscribeNotificationDevicePreference('a', () => updates++)
    savePushOptIn('a', 'customer')
    saveAnnouncementNotificationPreference('a', false)
    updateNotificationDevicePreference('a', { enabled: false, cleanup: true })
    assert.equal(updates, 1)
    assert.equal(notificationDeviceAllowsPush('a'), false)
    assert.equal(notificationDeviceAllowsPush('b'), true)
    assert.equal(hasPushOptIn('a', 'customer'), false)
    savePushOptIn('a', 'customer')
    saveAnnouncementNotificationPreference('a', true)
    assert.equal(readAnnouncementNotificationPreference('a'), false)
    updateNotificationDevicePreference('a', { enabled: true, cleanup: false })
    assert.equal(hasPushOptIn('a', 'customer'), true)
    assert.equal(readNotificationDevicePreference('a').cleanup, false)
    assert.equal(readAnnouncementNotificationPreference('a'), false)
    unsubscribe()
    updateNotificationDevicePreference('b', { enabled: false })
    assert.equal(updates, 2)
  } finally { Reflect.deleteProperty(globalThis, 'window') }
})
