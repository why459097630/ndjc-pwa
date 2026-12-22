import test from 'node:test'
import assert from 'node:assert/strict'
import { createPwaInstallController } from '../../src/pwa/pwaInstallController.ts'

function setup(userAgent, platform, standalone = false) {
  const window = new EventTarget()
  const document = new EventTarget()
  document.visibilityState = 'visible'
  window.navigator = { userAgent, platform, maxTouchPoints: 0 }
  window.matchMedia = () => ({ matches: standalone })
  window.localStorage = { setItem() {} }
  globalThis.window = window
  globalThis.document = document
  const controller = createPwaInstallController()
  controller.start()
  return { window, document, controller }
}

test('platform guides and standalone detection', () => {
  for (const [ua, platform, standalone, expected] of [
    ['iPhone Safari', 'iPhone', false, 'ios-manual'],
    ['iPhone CriOS Safari', 'iPhone', false, 'safari-required'],
    ['Macintosh Safari', 'MacIntel', false, 'mac-safari-manual'],
    ['Android Chrome', 'Linux', false, 'android-manual'],
    ['Windows Chrome Safari', 'Win32', false, 'desktop-manual'],
    ['Macintosh Chrome Safari', 'MacIntel', false, 'desktop-manual'],
    ['iPhone Safari', 'iPhone', true, 'standalone']
  ]) {
    const { controller } = setup(ua, platform, standalone)
    assert.equal(controller.getSnapshot().installState, expected)
    controller.dispose()
  }
})

test('install prompt is consumed once and dismissal returns to guide', async () => {
  const { window, controller } = setup('Windows Chrome Safari', 'Win32')
  let calls = 0
  const event = new Event('beforeinstallprompt', { cancelable: true })
  event.prompt = async () => { calls++ }
  event.userChoice = Promise.resolve({ outcome: 'dismissed' })
  window.dispatchEvent(event)
  assert.equal(event.defaultPrevented, true)
  assert.equal(controller.getSnapshot().installState, 'installable')
  controller.promptInstall()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(controller.getSnapshot().installState, 'desktop-manual')
  controller.promptInstall()
  assert.equal(calls, 1)
  controller.dispose()
})
