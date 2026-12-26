import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('日周排班表不显示空预约提示，日视图员工标题只显示姓名', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({ store_id: fixtureStore, enabled: true, employee_booking_enabled: true })
  fixture.data.store_employees.push({ id: 'emp-alex', store_id: fixtureStore, name: 'Alex', active: true })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  await expect(calendar).toBeVisible()
  const header = calendar.locator('[data-booking-calendar-header]')
  await expect(header.getByText('Alex', { exact: true })).toBeVisible()
  await expect.poll(() => header.getByText('Alex', { exact: true }).evaluate(name => {
    const cell = name.closest('[data-calendar-date]')!.getBoundingClientRect()
    const text = name.getBoundingClientRect()
    return Math.abs((cell.left + cell.right - text.left - text.right) / 2)
  })).toBeLessThan(2)
  await expect(header).toHaveText('TimeAlex')
  await expect(page.getByText('No appointments in this period')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(calendar).toBeVisible()
  await expect(page.getByText('No appointments in this period')).toHaveCount(0)
  await expect(page.getByText('Appointments will appear here when received.')).toHaveCount(0)
})

test('电脑端周表可用鼠标双向拖动且表头同步', async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop mouse interaction')
  await installBusinessFixture(context)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Week', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  const body = calendar.locator('[data-calendar-scroll]')
  const header = calendar.locator('[data-calendar-header-scroll]')
  await expect(calendar).toBeVisible()
  await expect.poll(() => body.evaluate(el => el.scrollWidth - el.clientWidth)).toBeGreaterThan(100)
  await body.evaluate(el => { el.scrollLeft = 0 })
  await expect.poll(() => header.evaluate(el => el.scrollLeft)).toBe(0)
  const box = await header.boundingBox()
  if (!box) throw new Error('Calendar header is not visible')
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 140, y, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => body.evaluate(el => el.scrollLeft)).toBeGreaterThan(80)
  await expect.poll(() => calendar.evaluate(el => Math.abs(
    el.querySelector<HTMLElement>('[data-calendar-header-scroll]')!.scrollLeft -
    el.querySelector<HTMLElement>('[data-calendar-scroll]')!.scrollLeft
  ))).toBeLessThanOrEqual(1)
  await page.mouse.move(x - 140, y)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => body.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1)
  await expect(page.getByRole('tab', { name: 'Week', exact: true })).toHaveAttribute('aria-selected', 'true')
})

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
  await expect.poll(() => calendar.locator('[data-calendar-scroll]').evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
  await expect.poll(() => calendar.evaluate(el => {
    const header = el.querySelector('[data-calendar-header-scroll]') as HTMLElement
    const body = el.querySelector('[data-calendar-scroll]') as HTMLElement
    return Math.abs(header.scrollLeft - body.scrollLeft)
  })).toBeLessThanOrEqual(1)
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

test('日周排班表纵向滚动时保留列标题', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.setViewportSize({ width: 390, height: 650 })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  for (const mode of ['Day', 'Week']) {
    await page.getByRole('tab', { name: mode, exact: true }).click()
    const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
    await expect(calendar).toBeVisible()
    const layer = page.locator('.ndjc-admin-appointments-list-layer')
    await layer.evaluate(el => { el.scrollTop = 400 })
    await expect.poll(() => calendar.evaluate(el => {
      const heading = el.querySelector('[data-calendar-header-scroll]')!.parentElement!.getBoundingClientRect()
      const toolbar = document.querySelector('.ndjc-admin-appointments-header-wrap')!.getBoundingClientRect()
      return Math.abs(heading.top - toolbar.bottom)
    })).toBeLessThanOrEqual(12)
    await layer.evaluate(el => { el.scrollTop = 0 })
    await expect(page.getByRole('tab', { name: mode, exact: true })).toBeVisible()
  }
})

test('预约卡片按可用高度展示服务和客户，状态保留在可访问名称中', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date().toISOString().slice(0, 10)
  for (const [name, start, end, duration, status] of [
    ['Short', '09:00', '09:15', 15, 'pending'],
    ['Medium', '10:00', '10:30', 30, 'confirmed'],
    ['Long', '11:00', '12:00', 60, 'completed']
  ] as const) {
    f.data.appointment_requests.push({
      id: 'tile-' + name, store_id: fixtureStore, client_id: 'client-' + name,
      source_dish_id: 'dish-hair', customer_name: name, service_title: 'Test Haircut',
      preferred_date: date, preferred_time: start, booking_start_local: date + 'T' + start + ':00',
      booking_end_local: date + 'T' + end + ':00', booking_duration_minutes: duration,
      booking_time_zone: 'UTC', status, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('tab', { name: 'Day', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Scrollable booking calendar' })
  const short = calendar.getByRole('button', { name: /Short, Test Haircut/ })
  const medium = calendar.getByRole('button', { name: /Medium, Test Haircut/ })
  const long = calendar.getByRole('button', { name: /Long, Test Haircut/ })
  await expect(short).toContainText('Test Haircut')
  await expect(short).not.toContainText('Short')
  await expect(medium).toContainText('Test Haircut')
  await expect(medium).toContainText('Medium')
  await expect(long).toContainText('Long')
  await expect(long).not.toContainText('11:00')
  await expect(long).not.toContainText(/completed/i)
  await expect(long).toHaveAccessibleName(/Long, Test Haircut, 11:00, Completed/)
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
