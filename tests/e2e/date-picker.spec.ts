import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { selectDate } from './date-picker-helper'

test('员工日期日历支持跨月、清除、取消和保存', async ({ context, page }, testInfo) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Employees/ }).click()
  await page.getByRole('button', { name: 'Add employee' }).click()
  await page.getByRole('textbox', { name: 'Name *', exact: true }).fill('Calendar test')
  await page.getByRole('button', { name: 'Add date' }).click()
  const field = page.getByLabel('Date *', { exact: true })
  await selectDate(page, field, '2028-02-29')
  await expect(field).toContainText('2028-02-29')
  await field.click()
  const dialog = page.getByRole('dialog', { name: 'Select date' })
  await expect(dialog.getByRole('button', { name: '2028-02-29' })).toHaveAttribute('aria-pressed', 'true')
  if (testInfo.project.name === 'desktop') {
    const popup = (await dialog.boundingBox())!
    const surface = (await page.locator('.ndjc-unified-background').boundingBox())!
    expect(popup.x).toBeGreaterThanOrEqual(surface.x)
    expect(popup.x + popup.width).toBeLessThanOrEqual(surface.x + surface.width)
    const fieldBox = (await field.boundingBox())!
    const viewportHeight = page.viewportSize()!.height
    if (Math.max(fieldBox.y, viewportHeight - fieldBox.y - fieldBox.height) >= popup.height + 20) {
      const gap = Math.min(Math.abs(fieldBox.y - popup.y - popup.height), Math.abs(popup.y - fieldBox.y - fieldBox.height))
      expect(gap).toBeLessThanOrEqual(12)
    }
  }
  await dialog.getByRole('button', { name: 'Next month' }).click()
  await expect(dialog.getByRole('button', { name: '2028-03-01' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(field).toContainText('2028-02-29')
  await field.click()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(field).toContainText('YYYY-MM-DD')
  await selectDate(page, field, '2028-02-29')
  await page.getByRole('button', { name: 'Save employee' }).click()
  await expect.poll(() => fixture.data.store_employees[0]?.date_exceptions).toEqual([{ date: '2028-02-29', kind: 'off' }])
})

test('预约 List 和 Day 使用同一日历，模式旁不显示日期标题', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const today = new Date().toISOString().slice(0, 10)
  fixture.data.appointment_requests.push({ id: 'today-picker', store_id: fixtureStore, client_id: '00000000-0000-4000-8000-000000000001',
    service_title: 'Test Haircut', preferred_date: today, preferred_time: '10:00', status: 'confirmed' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'List', exact: true }).click()
  await page.getByRole('button', { name: 'Open calendar filter' }).click()
  const dialog = page.getByRole('dialog', { name: 'Select date' })
  await expect(dialog.getByRole('button', { name: 'Choose month' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Previous month' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Clear', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Today', exact: true }).click()
  await page.getByRole('button', { name: 'Open calendar filter' }).click()
  await expect(dialog.getByRole('button', { name: /\d{4}-\d{2}-\d{2}/ }).first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  await expect(page.getByRole('tablist', { name: 'Appointment view' }).locator('..')).not.toContainText(/\d{4}/)
  await page.getByLabel('Go to date').click()
  await expect(dialog.getByRole('button', { name: 'Choose month' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Next month' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(page.getByRole('tablist', { name: 'Appointment view' }).locator('..')).not.toContainText(/\d{4}/)
})
