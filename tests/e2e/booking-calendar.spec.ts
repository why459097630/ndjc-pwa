import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('预约日历横向滚动并在关闭详情后保留日期与周视图 @BOOKADMIN-02 @BOOKADMIN-05', async ({ context, page, browserName }, testInfo) => {
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  f.data.appointment_requests.push({
    id: 'booking-calendar-test', store_id: fixtureStore, client_id: 'client-calendar',
    source_dish_id: 'dish-hair', customer_name: 'Calendar Customer', customer_contact: 'test@example.test', service_title: 'Test Haircut',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
    status: 'pending', updated_at: new Date().toISOString(), created_at: new Date().toISOString()
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(calendar).toBeVisible()
  const bounds = await calendar.boundingBox()
  if (!bounds) throw new Error('Calendar is not visible')
  const x = bounds.x + bounds.width - 30, y = bounds.y + 35
  if (testInfo.project.name === 'mobile' && browserName === 'chromium') {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 30, y }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 240, y, { steps: 8 })
    await page.mouse.up()
  }
  await expect.poll(() => calendar.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(calendar.getByRole('button', { name: /Calendar Customer/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Last week' }).click()
  await expect(calendar.getByRole('button', { name: /Calendar Customer/ })).toBeVisible()
  const booking = page.getByRole('button', { name: /Calendar Customer, Test Haircut/ })
  await booking.click()
  await expect(page.getByText('Appointment details', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Week', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'This week' })).toBeVisible()
})

test('日周日历显示日期、预约摘要并可切换到当天 @BOOKADMIN-02', async ({ context, page }, testInfo) => {
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  f.data.appointment_requests.push({
    id: 'booking-calendar-summary', store_id: fixtureStore, client_id: 'client-summary',
    source_dish_id: 'dish-hair', customer_name: 'Summary Customer', customer_contact: 'test@example.test', service_title: 'Test Haircut',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
    status: 'confirmed', updated_at: new Date().toISOString(), created_at: new Date().toISOString()
  })
  await page.setViewportSize(testInfo.project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 900 })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(calendar).toBeVisible()
  await expect(calendar.locator('[data-booking-calendar-header]')).toContainText('Time')
  await expect(calendar.locator('[data-booking-calendar-header] button')).toHaveCount(7)
  const booking = calendar.getByRole('button', { name: /Summary Customer, Test Haircut/ })
  await expect(booking).toContainText('Summary Customer')
  await expect(booking).toContainText('Test Haircut')
  const today = calendar.locator('button[aria-current="date"]')
  await expect(today).toHaveCount(1)
  await today.click()
  await expect(page.getByRole('tab', { name: 'Day', exact: true })).toBeVisible()
  await expect(calendar.locator('[data-booking-calendar-header]')).toContainText('Time')
  await expect(calendar.locator('[data-booking-calendar-header] button')).toHaveCount(0)
  await expect(calendar.getByRole('button', { name: /Summary Customer, Test Haircut/ })).toBeVisible()
  await calendar.getByRole('button', { name: /Summary Customer, Test Haircut/ }).click()
  await expect(page.getByText('Appointment details', { exact: true })).toBeVisible()
})
