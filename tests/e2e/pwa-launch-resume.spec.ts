import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('桌面启动与前后台切换保留当前编辑页', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York', booking_window_days: 7
  })
  await context.addInitScript(() => {
    const state = window as unknown as { testLaunch?: (params: { targetURL: string }) => void }
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: {
      setConsumer: (consumer: typeof state.testLaunch) => { state.testLaunch = consumer }
    } })
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const zone = page.getByRole('combobox', { name: 'Store time zone' })
  await expect(zone).toHaveAttribute('data-value', 'America/New_York')
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  const draft = await zone.getAttribute('data-value')
  const origin = await page.evaluate(() => performance.timeOrigin)
  await expect.poll(() => page.evaluate(() => Boolean((window as any).testLaunch))).toBe(true)
  await page.evaluate(store => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    ;(window as any).testLaunch({ targetURL: location.origin + '/pwa/' + store })
  }, fixtureStore)
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin)
  await expect(zone).toHaveAttribute('data-value', draft!)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeVisible()
})
