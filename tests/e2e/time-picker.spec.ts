import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { selectTime } from './time-picker-helper'

test('员工和预约设置共用时间选择器，支持分钟、取消和保存', async ({ context, page }, testInfo) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Add employee' }).click()
  const start = page.getByRole('button', { name: 'Start *', exact: true }).first()
  await start.click()
  let dialog = page.getByRole('dialog', { name: 'Start time' })
  await expect(dialog).toBeVisible()
  if (testInfo.project.name === 'desktop') {
    const popup = await dialog.boundingBox()
    const surface = await page.locator('.ndjc-unified-background').boundingBox()
    expect(popup).not.toBeNull()
    expect(surface).not.toBeNull()
    expect(popup!.width).toBeLessThanOrEqual(248)
    expect(popup!.x).toBeGreaterThanOrEqual(surface!.x)
    expect(popup!.x + popup!.width).toBeLessThanOrEqual(surface!.x + surface!.width)
    const field = (await start.boundingBox())!
    const viewportHeight = page.viewportSize()!.height
    if (Math.max(field.y, viewportHeight - field.y - field.height) >= popup!.height + 20) {
      const gap = Math.min(Math.abs(field.y - popup!.y - popup!.height), Math.abs(popup!.y - field.y - field.height))
      expect(gap).toBeLessThanOrEqual(12)
    }
  }
  await expect(dialog.getByRole('group', { name: 'Hours' }).getByRole('button', { name: '09', exact: true }))
    .toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: testInfo.outputPath('employee-time-picker.png') })
  await dialog.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: '37', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(start).toContainText('09:00')
  await selectTime(page, start, '09:37')
  await expect(start).toContainText('09:37')
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Time test')
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => fixture.data.store_employees.length).toBe(1)
  expect((fixture.data.store_employees[0].weekly_schedule as { weekday: number; start: string }[])
    .find(shift => shift.weekday === 0)?.start).toBe('09:37')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await selectTime(page, page.getByRole('button', { name: 'End', exact: true }), '17:45')
  await expect(page.getByRole('button', { name: 'End', exact: true })).toContainText('17:45')
  await expect(page.getByRole('button', { name: 'Start', exact: true }).locator('svg')).toBeVisible()
  await expect(page.getByRole('button', { name: 'End', exact: true }).locator('svg')).toBeVisible()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings.find(row => row.store_id === fixtureStore)?.available_end_time).toBe('17:45')
})
