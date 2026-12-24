import { test, expect, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function pick(page: Page, row: string, option: string) {
  await page.locator('.ndjc-appointment-filter-row').filter({
    has: page.locator('.ndjc-appointment-filter-label', { hasText: new RegExp('^' + row + '$') })
  }).getByRole('button', { name: option, exact: true }).click()
}

test('G-X48 G-X49 顾客和商家按状态及服务查询未加载预约', async ({ browser, context, page }) => {
  test.setTimeout(90000)
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  for (let i = 0; i < 25; i++) f.data.appointment_requests.push({
    id: 'filter-' + i, store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
    service_title: 'Test Haircut', customer_name: 'Guest ' + i, customer_contact: 'guest@example.test',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'pending',
    created_at: new Date(Date.now() + i * 1000).toISOString(), updated_at: new Date().toISOString()
  })
  f.data.appointment_requests.push({ ...f.data.appointment_requests[0], id: 'filtered-target',
    source_dish_id: 'dish-care', service_title: 'Test Facial', status: 'confirmed',
    created_at: '2020-01-01T00:00:00Z' })
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  const guestFixture = await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await pick(guest, 'Status', 'Confirmed')
    await pick(guest, 'Item', 'Test Facial')
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Facial', { exact: true }).first().click()
    await guest.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
    await expect(guest.locator('.ndjc-bookings-list-items').getByText('Test Facial', { exact: true }).first()).toBeVisible()
    expect(guestFixture.requests.some(r => r.path === '/rest/v1/rpc/ndjc_appointment_list_page' &&
      (r.body as any)?.p_status === 'confirmed' && (r.body as any)?.p_service === 'Test Facial')).toBeTruthy()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await pick(page, 'Status', 'Confirmed')
    await pick(page, 'Item', 'Test Facial')
    await page.getByRole('button', { name: /Test Facial.*Time/ }).click()
    await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
    await expect(page.getByText('Test Facial', { exact: true }).first()).toBeVisible()
    expect(f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_merchant_appointment_list_page' &&
      (r.body as any)?.p_status === 'confirmed' && (r.body as any)?.p_service === 'Test Facial')).toBeTruthy()
  } finally { await gc.close() }
})

test('G-X51 时段请求失败后重试重新读取可用时间', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.failAlways('POST', '/rest/v1/rpc/ndjc_booking_slots')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('button', { name: 'Retry availability' })).toBeVisible()
  f.clearFailure('POST', '/rest/v1/rpc/ndjc_booking_slots')
  await page.getByRole('button', { name: 'Retry availability' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await expect(page.getByRole('button', { name: '10:00', exact: true })).toBeEnabled()
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_booking_slots').length).toBeGreaterThanOrEqual(2)
})

test('预约按预约时间跨页排序，查询失败显示错误并保留上次数据', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
  for (let i = 0; i < 21; i++) {
    const date = day(i === 0 ? 2 : i + 4)
    f.data.appointment_requests.push({
      id: 'ordered-' + i, store_id: fixtureStore, client_id: defaultGuestId,
      service_title: i === 0 ? 'Earliest service' : 'Later service ' + i,
      customer_name: 'Guest ' + i, customer_contact: 'guest@example.test',
      preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
      booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'pending',
      created_at: new Date(Date.now() + i * 1000).toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await expect(page.getByRole('button', { name: /Earliest service.*Time/ })).toBeVisible()
  f.failNext('POST', '/rest/v1/rpc/ndjc_merchant_appointment_list_page')
  await pick(page, 'Status', 'Confirmed')
  await expect(page.getByText('Unable to refresh appointments. Please retry.').first()).toBeVisible()
  await pick(page, 'Status', 'All')
  await expect(page.getByRole('button', { name: /Earliest service.*Time/ })).toBeVisible()
})
