import { test, expect, type Page } from '@playwright/test'
import { fixtureStore, defaultGuestId } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { chooseSelectValue } from './select-field-helper'

test.use({ timezoneId: 'Asia/Tokyo' })
test.setTimeout(120000)

async function openBookingSettings(page: Page) {
  await page.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
}

test('首次使用设备时区，确认后跨设备保持店铺时区并可搜索修改', async ({ browser, context, page }) => {
  const fixture = await installBusinessFixture(context)
  await openBookingSettings(page)
  await expect(page.getByText(/Tokyo \(/)).toBeVisible()
  await expect(page.getByText('Confirm the suggested time zone when you save settings.')).toBeVisible()
  expect(fixture.data.appointment_settings).toHaveLength(0)
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('Asia/Tokyo')
  await expect(page.getByText('Settings saved.')).toBeVisible()

  const other = await browser.newContext({ timezoneId: 'America/Los_Angeles', serviceWorkers: 'block' })
  await installBusinessFixture(other, { sharedData: fixture.data })
  const second = await other.newPage()
  try {
    await openBookingSettings(second)
    await expect(second.getByText(/Tokyo \(/)).toBeVisible()
    await second.getByRole('button', { name: 'Change', exact: true }).click()
    await second.getByPlaceholder('e.g. Boston').fill('Boston')
    await chooseSelectValue(second.getByRole('combobox', { name: 'Time zone' }), 'America/New_York')
    await expect(second.getByText(/New York \(/)).toBeVisible()
    expect(fixture.data.appointment_settings[0].store_time_zone).toBe('Asia/Tokyo')
    await second.getByRole('button', { name: 'Save settings' }).click()
    await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('America/New_York')
    await second.getByRole('button', { name: 'Back', exact: true }).click()
    await second.getByRole('button', { name: /^Booking settings/ }).click()
    await expect(second.getByText(/New York \(/)).toBeVisible()

    await second.getByRole('button', { name: 'Back', exact: true }).click()
    await second.getByRole('button', { name: /^Appointments/ }).click()
    await second.getByRole('tab', { name: 'Day' }).click()
    await expect(second.getByText('Time zone · America/New_York')).toBeVisible()

    const guestContext = await browser.newContext({ timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' })
    await installBusinessFixture(guestContext, { guestId: defaultGuestId, sharedData: fixture.data })
    const guest = await guestContext.newPage()
    try {
      await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
      await guest.getByText('Test Haircut', { exact: true }).click()
      await guest.getByRole('button', { name: 'Book appointment' }).click()
      await expect(guest.getByText('30 min · America/New_York', { exact: true })).toBeVisible()
      await guest.getByRole('button', { name: /Today/ }).first().click()
      await guest.getByPlaceholder('Enter your name').fill('Time zone guest')
      await guest.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
      await guest.getByRole('button', { name: '10:00', exact: true }).click()
      await guest.getByRole('button', { name: 'Submit request' }).click()
      await guest.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
      await expect.poll(() => fixture.data.appointment_requests.length).toBe(1)
      expect(fixture.data.appointment_requests[0]).toMatchObject({
        store_id: fixtureStore, customer_name: 'Time zone guest', preferred_time: '10:00'
      })
    } finally { await guestContext.close() }
  } finally { await other.close() }
})

test('已保存的 UTC 不被设备覆盖，缺少时区列表时仍可手动选择', async ({ context, page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true })
  })
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'UTC', updated_at: '2026-01-01T00:00:00.000Z'
  })
  await openBookingSettings(page)
  await expect(page.getByText('UTC', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await page.getByPlaceholder('e.g. Boston').fill('America/New_York')
  await chooseSelectValue(page.getByRole('combobox', { name: 'Time zone' }), 'America/New_York')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('America/New_York')
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  await expect(page.getByText(/Tokyo \(/)).toBeVisible()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('Asia/Tokyo')
})

test('只读店铺不可更改时区或保存设置', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const store = fixture.data.stores.find(row => row.store_id === fixtureStore)!
  store.is_write_allowed = false
  store.service_status = 'read_only'
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York', updated_at: '2026-01-01T00:00:00.000Z'
  })
  await openBookingSettings(page)
  await expect(page.getByText(/New York \(/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  expect(fixture.data.appointment_settings[0].store_time_zone).toBe('America/New_York')
})

test('时区保存失败时保留选择并允许重试', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York', updated_at: '2026-01-01T00:00:00.000Z'
  })
  await openBookingSettings(page)
  await expect(page.getByText(/New York \(/)).toBeVisible()
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  fixture.failNext('PATCH', '/rest/v1/appointment_settings')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Booking settings saved locally, but cloud sync failed.')).toBeVisible()
  await expect(page.getByText(/Tokyo \(/)).toBeVisible()
  expect(fixture.data.appointment_settings[0].store_time_zone).toBe('America/New_York')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.store_time_zone).toBe('Asia/Tokyo')
})

test('云端时区延迟加载时保留其他设置草稿', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York', updated_at: '2026-01-01T00:00:00.000Z'
  })
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let held = 0
  await context.route(url => url.pathname === '/rest/v1/appointment_settings', async route => {
    if (route.request().method() === 'GET') { held++; await gate }
    await route.fallback()
  })
  try {
    await page.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    await expect.poll(() => held).toBeGreaterThan(0)
    await expect(page.getByText(/Tokyo \(/)).toBeVisible()
    await page.getByRole('button', { name: 'Appointment booking', exact: true }).click()
    release()
    await expect(page.getByText(/New York \(/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Appointment booking', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect.poll(() => fixture.data.appointment_settings[0]?.enabled).toBe(false)
    expect(fixture.data.appointment_settings[0].store_time_zone).toBe('America/New_York')
  } finally { release() }
})
