import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { selectTime } from './time-picker-helper'
import { chooseSelectValue } from './select-field-helper'

test.use({ timezoneId: 'Asia/Tokyo' })
test.setTimeout(60000)

async function openSettings(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByRole('combobox', { name: 'Store time zone' })).toHaveAttribute('data-value', 'America/New_York')
}

function back(page: Page) { return page.getByRole('button', { name: 'Back', exact: true }) }
function home(page: Page) { return page.getByRole('button', { name: 'Home', exact: true }) }
function dialog(page: Page) { return page.getByRole('dialog', { name: 'Discard unsaved changes?' }) }

function savedSettings() {
  return { store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York',
    available_start_time: '09:00', available_end_time: '17:00', updated_at: '2026-01-01T00:00:00.000Z' }
}

test('未修改和恢复原值可以直接退出', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  await openSettings(page)
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const booking = page.getByRole('button', { name: 'Appointment booking', exact: true })
  await booking.click()
  await booking.click()
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Booking settings/ })).toBeVisible()
})

test('返回与首页均确认，留在页面保留草稿，丢弃后恢复', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  await openSettings(page)
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  await expect(page.getByRole('combobox', { name: 'Store time zone' })).toHaveAttribute('data-value', 'Asia/Tokyo')
  expect(fixture.data.appointment_settings[0].store_time_zone).toBe('America/New_York')
  await back(page).click()
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(page.getByRole('combobox', { name: 'Store time zone' })).toHaveAttribute('data-value', 'Asia/Tokyo')
  await page.evaluate(() => window.history.back())
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await home(page).click()
  await dialog(page).getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('heading', { name: 'Booking settings' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await expect(page.getByRole('combobox', { name: 'Store time zone' })).toHaveAttribute('data-value', 'America/New_York')
})

test('营业与休息时间无效时标红并滚动，修正后保存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  await openSettings(page)
  const end = page.getByRole('button', { name: 'End', exact: true })
  await selectTime(page, end, '08:00')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(end).toHaveAttribute('aria-invalid', 'true')
  await expect(end).toBeInViewport()
  await expect(page.getByText('End time must be after start time.')).toBeVisible()
  expect(fixture.requests.filter(r => r.path === '/rest/v1/appointment_settings' && r.method !== 'GET')).toHaveLength(0)
  await back(page).click()
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(end).toBeInViewport()
  await selectTime(page, end, '17:00')
  await page.getByRole('button', { name: 'Store break', exact: true }).click()
  const breakEnd = page.getByRole('button', { name: 'Break ends', exact: true })
  await selectTime(page, breakEnd, '11:00')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(breakEnd).toHaveAttribute('aria-invalid', 'true')
  await expect(breakEnd).toBeInViewport()
  await selectTime(page, breakEnd, '13:00')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
})

test('仅修改订金也确认退出，条件必填校验后才能保存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  fixture.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  await openSettings(page)
  const amount = page.getByLabel('Default deposit amount')
  const hours = page.getByLabel('Full refund notice (hours)')
  await expect(amount).toBeVisible()
  await amount.fill('')
  await hours.fill('169')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(amount).toHaveAttribute('aria-invalid', 'true')
  await expect(amount).toBeInViewport()
  await amount.fill('20')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(hours).toHaveAttribute('aria-invalid', 'true')
  await expect(hours).toBeInViewport()
  await back(page).click()
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await hours.fill('48')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
})

test('保存失败保留草稿和离页确认，重试成功后直接返回', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  await openSettings(page)
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  fixture.failNext('PATCH', '/rest/v1/appointment_settings')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Unable to save booking settings. Please retry.')).toBeVisible()
  await back(page).click()
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(page.getByRole('combobox', { name: 'Store time zone' })).toHaveAttribute('data-value', 'Asia/Tokyo')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('Asia/Tokyo')
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await back(page).click()
  await expect(dialog(page)).toHaveCount(0)
})

test('无效店铺时区提示必填错误，使用设备时区后可保存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({ ...savedSettings(), store_time_zone: 'America/Boston' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const zone = page.getByRole('combobox', { name: 'Store time zone' })
  await expect(zone).toHaveAttribute('data-value', 'America/Boston')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(zone).toHaveAttribute('aria-invalid', 'true')
  await expect(zone).toBeInViewport()
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  await expect(zone).not.toHaveAttribute('aria-invalid', 'true')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('Asia/Tokyo')
  await expect(page.getByText('Settings saved.')).toBeVisible()
})

test('订金校验只滚动表单，顶部导航保持可用且可继续上下滚动', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push(savedSettings())
  fixture.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  await openSettings(page)
  await expect(page.getByLabel('Default deposit amount')).toBeVisible()
  await chooseSelectValue(page.getByRole('combobox', { name: 'Default deposit method' }), 'percent')
  const percentage = page.getByLabel('Default percentage')
  await percentage.fill('')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(percentage).toHaveAttribute('aria-invalid', 'true')
  const scrollState = () => percentage.evaluate(input => {
    const surface = input.closest<HTMLElement>('.ndjc-unified-background')!
    let scroller = input.parentElement!
    while (scroller && getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement!
    const field = input.closest('[data-booking-field]')!.getBoundingClientRect()
    const bounds = scroller.getBoundingClientRect()
    const nav = surface.querySelector('nav')!.getBoundingClientRect()
    const button = surface.querySelector<HTMLElement>('button[aria-label="Back"]')!
    const rect = button.getBoundingClientRect()
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    const centeredTop = scroller.scrollTop + field.top - bounds.top - (scroller.clientHeight - field.height) / 2
    const reachableTop = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, centeredTop))
    return { outer: surface.scrollTop, inner: scroller.scrollTop, navTop: nav.top,
      alignmentDistance: Math.abs(scroller.scrollTop - reachableTop),
      backUsable: Boolean(hit && button.contains(hit)) }
  })
  await expect.poll(async () => (await scrollState()).alignmentDistance).toBeLessThan(3)
  await expect(percentage).toBeInViewport()
  expect(await scrollState()).toMatchObject({ outer: 0, navTop: 0, backUsable: true })
  const innerBefore = (await scrollState()).inner
  const viewport = page.viewportSize()!
  await page.mouse.move(viewport.width / 2, viewport.height / 2)
  await page.mouse.wheel(0, -400)
  await expect.poll(async () => (await scrollState()).inner).toBeLessThan(innerBefore)
  const afterUp = (await scrollState()).inner
  await page.mouse.wheel(0, 400)
  await expect.poll(async () => (await scrollState()).inner).toBeGreaterThan(afterUp)
  await page.mouse.wheel(0, -4000)
  await expect.poll(async () => (await scrollState()).inner).toBe(0)
  await back(page).click()
  await expect(dialog(page)).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(percentage).toBeInViewport()
  expect(await scrollState()).toMatchObject({ outer: 0, navTop: 0, backUsable: true })
})
