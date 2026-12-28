import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('短暂后台保留列表，长时间后台静默更新且保留旧内容直到返回', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const count = () => f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits').length
  const before = count()
  f.data.dishes.find(r => r.id === 'dish-hair')!.name = 'Refreshed haircut'
  const resume = async (duration: number) => page.evaluate(ms => {
    window.dispatchEvent(new CustomEvent('ndjc:showcase-app-lifecycle', {
      detail: { phase: 'foreground', shouldRecoverFromBackground: true, backgroundDurationMs: ms }
    }))
  }, duration)
  await resume(1000)
  await page.waitForTimeout(500)
  expect(count()).toBe(before)
  const release = f.holdNext('POST', '/rest/v1/rpc/ndjc_public_catalog_with_deposits')
  try {
    await expect.poll(async () => { await resume(60_000); return count() }, {
      timeout: 15000, intervals: [1000]
    }).toBeGreaterThan(before)
    await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  } finally { release() }
  await expect(page.getByText('Refreshed haircut', { exact: true })).toBeVisible()
})

test('预约设置恢复刷新保留已修改字段并更新未修改字段', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York',
    booking_window_days: 7, updated_at: '2026-01-01T00:00:00.000Z'
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const zone = page.getByRole('combobox', { name: 'Store time zone' })
  await expect(zone).toHaveAttribute('data-value', 'America/New_York')
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  const draftZone = await zone.getAttribute('data-value')
  expect(draftZone).not.toBe('America/New_York')
  f.data.appointment_settings[0].booking_window_days = 14
  const windowField = page.getByRole('combobox', { name: 'Booking window' })
  await expect.poll(async () => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('ndjc:showcase-app-lifecycle', {
      detail: { phase: 'foreground', shouldRecoverFromBackground: true, backgroundDurationMs: 60_000 }
    })))
    return windowField.getAttribute('data-value')
  }, { timeout: 20000, intervals: [1000] }).toBe('14')
  await expect(zone).toHaveAttribute('data-value', draftZone!)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeVisible()
})
