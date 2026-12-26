import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('两台商家设备编辑员工时保留冲突草稿', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const other = await browser.newContext()
  await installBusinessFixture(other, { sharedData: f.data })
  const second = await other.newPage()
  try {
    await page.goto('/pwa/' + fixtureStore); await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: 'Add employee' }).click()
    await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Original')
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => f.data.store_employees.length).toBe(1)
    await second.goto('http://127.0.0.1:3100/pwa/' + fixtureStore); await signIn(second)
    await second.getByRole('button', { name: /^Employees/ }).click()
    await second.getByRole('button', { name: /^Original.*View schedule/ }).click()
    await expect(second.getByRole('textbox', { name: 'Name *', exact: true })).toHaveValue('Original')
    await page.goto('/pwa/' + fixtureStore); await signIn(page)
    await page.getByRole('button', { name: /^Employees/ }).click()
    await page.getByRole('button', { name: /^Original.*View schedule/ }).click()
    await expect(page.getByRole('textbox', { name: 'Name *', exact: true })).toHaveValue('Original')
    await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('First edit')
    await page.getByRole('button', { name: 'Save employee' }).click()
    await expect.poll(() => f.data.store_employees[0].name).toBe('First edit')
    await second.getByRole('textbox', { name: 'Name *', exact: true }).fill('Second edit')
    await second.getByRole('button', { name: 'Save employee' }).click()
    await expect(second.getByText(/Employee changed on another device/)).toBeVisible()
    await expect(second.getByRole('textbox', { name: 'Name *', exact: true })).toHaveValue('Second edit')
    expect(f.data.store_employees[0].name).toBe('First edit')
    await second.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(second.getByRole('dialog')).toBeVisible()
    await second.getByRole('button', { name: 'Stay', exact: true }).click()
  } finally { await other.close() }
})

for (const kind of ['booking', 'deposit'] as const) {
  test(`两台设备保存${kind === 'booking' ? '预约' : '订金'}设置时拒绝旧版本`, async ({ browser, context, page }) => {
    test.setTimeout(120000)
    const f = await installBusinessFixture(context)
    f.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York', updated_at: '2026-01-01T00:00:00.000Z' })
    f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24, updated_at: '2026-01-01T00:00:00.000Z' }]
    const other = await browser.newContext()
    await installBusinessFixture(other, { sharedData: f.data })
    const second = await other.newPage()
    const open = async (p: typeof page) => {
      await p.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
      await signIn(p)
      await p.getByRole('button', { name: /^Booking settings/ }).click()
      await expect(p.getByText(/New York \(/)).toBeVisible()
    }
    try {
      await open(second)
      await open(page)
      if (kind === 'booking') {
        await page.getByRole('button', { name: 'Appointment booking', exact: true }).click()
        await page.getByRole('button', { name: 'Save settings' }).click()
        await expect.poll(() => f.data.appointment_settings[0].enabled).toBe(false)
        await second.getByRole('button', { name: 'Appointment booking', exact: true }).click()
        await second.getByRole('button', { name: 'Save settings' }).click()
        await expect(second.getByText(/Booking settings changed on another device/)).toBeVisible()
        expect(f.data.appointment_settings[0].enabled).toBe(false)
        await page.getByRole('button', { name: 'Appointment booking', exact: true }).click()
        await page.getByRole('button', { name: 'Save settings' }).click()
        await expect.poll(() => f.data.appointment_settings[0].enabled).toBe(true)
      } else {
        await page.getByLabel('Full refund notice (hours)').fill('48')
        await page.getByRole('button', { name: 'Save settings' }).click()
        await expect(page.getByText('Settings saved.')).toBeVisible()
        await second.getByLabel('Full refund notice (hours)').fill('72')
        await second.getByRole('button', { name: 'Save settings' }).click()
        await expect(second.getByText(/Unable to save. Check Stripe readiness/)).toBeVisible()
        await expect(second.getByLabel('Full refund notice (hours)')).toHaveValue('72')
        expect(f.data.fixture_deposit_settings[0].cancel_notice_hours).toBe(48)
      }
    } finally { await other.close() }
  })
}
