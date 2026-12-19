import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openBooking(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
}

test('预约缺少资料时禁止提交 @APPT-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openBooking(page)
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  expect(f.data.appointment_requests).toHaveLength(0)
})

test('预约确认后只写入一条所选服务记录 @APPT-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openBooking(page)
  await page.getByPlaceholder('Enter your name').fill('Test Customer')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('customer@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect.poll(() => f.data.appointment_requests.length).toBe(1)
  expect(f.data.appointment_requests[0]).toMatchObject({
    store_id: fixtureStore, customer_name: 'Test Customer', source_dish_id: 'dish-hair', preferred_time: '10:00'
  })
})

test('不可用时段不可选 @APPT-04', async ({ context, page }) => {
  await installBusinessFixture(context)
  await openBooking(page)
  await expect(page.getByRole('button', { name: '10:00', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: '10:30', exact: true })).toHaveCount(0)
})

test('提交处理中禁止重复预约 @APPT-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.delayNext('POST', '/rest/v1/rpc/ndjc_submit_booking', 1500)
  await openBooking(page)
  await page.getByPlaceholder('Enter your name').fill('Test Customer')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('customer@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
  await expect.poll(() => f.data.appointment_requests.length).toBe(1)
  expect(f.requests.filter((r) => r.path === '/rest/v1/rpc/ndjc_submit_booking')).toHaveLength(1)
})

test('关闭预约后顾客不能从商品发起预约 @BOOKSET-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const toggle = page.getByRole('button', { name: 'Appointment booking', exact: true })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => f.data.appointment_settings.find(r => r.store_id === fixtureStore)?.enabled).toBe(false)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toHaveCount(0)
  expect(f.data.appointment_requests).toHaveLength(0)
})
