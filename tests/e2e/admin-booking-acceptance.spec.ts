import { selectDate } from './date-picker-helper'
import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const guestId = '00000000-0000-4000-8000-000000000002'
function booking(id: string, date: string, name: string) {
  return { id, store_id: fixtureStore, client_id: guestId, source_dish_id: 'dish-hair',
    customer_name: name, customer_contact: 'guest@example.test', service_title: 'Test Haircut',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_duration_minutes: 30, booking_time_zone: 'UTC',
    status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
}

test('商家取消后顾客刷新看到取消状态 @BOOKADMIN-04', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  f.data.appointment_requests.push(booking('cancel-test', date, 'Cancel Customer'))
  const guestContext = await browser.newContext()
  await installBusinessFixture(guestContext, { guestId, sharedData: f.data })
  const guest = await guestContext.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect(guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toBeVisible()
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('tab', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await page.getByRole('button', { name: /Cancel Customer, Test Haircut/ }).click()
    await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('dialog', { name: 'Cancel this appointment?' }).getByRole('button', { name: 'Cancel appointment' }).click()
    await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
    expect(f.data.appointment_requests[0].cancelled_by).toBe('merchant')
    await guest.reload()
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect(guest.locator('.ndjc-bookings-list-items').getByText('Merchant canceled', { exact: true }).first()).toBeVisible()
  } finally { await guestContext.close() }
})

test('历史日期筛选从云端加载后续页且排除其他日期 @BOOKADMIN-06', async ({ context, page }) => {
  test.setTimeout(120000)
  const f = await installBusinessFixture(context)
  const day = new Date()
  day.setDate(day.getDate() - 2)
  const date = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-')
  for (let i = 0; i < 25; i++) f.data.appointment_requests.push({ ...booking('history-' + i, date, 'History ' + i), status: 'completed' })
  f.data.appointment_requests.push({ ...booking('outside', '2020-01-01', 'Outside date'), status: 'completed' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.getByRole('button', { name: 'Open calendar filter' }).click()
  const sheet = page.getByRole('dialog', { name: 'Select date' })
  if (day.getMonth() !== new Date().getMonth()) await sheet.getByRole('button', { name: 'Previous month' }).click()
  const filteredResponse = page.waitForResponse(response => {
    const url = new URL(response.url())
    const body = response.request().postDataJSON()
    return url.pathname === '/rest/v1/rpc/ndjc_merchant_appointment_list_page' &&
      body?.p_date === date && body?.p_offset === 0
  })
  await sheet.getByRole('button', { name: date, exact: true }).click()
  await filteredResponse
  await expect(page.locator('.ndjc-admin-appointments-list-items').getByRole('button', { name: /Test Haircut/ }).first()).toBeVisible()
  await expect(page.getByText('Outside date', { exact: true })).toHaveCount(0)
  const more = page.getByRole('button', { name: 'Load more' })
  await expect(more).toBeVisible()
  // Scrolling to the footer automatically loads the next page.
  const nextPage = page.waitForResponse(response => {
    const request = response.request()
    return new URL(response.url()).pathname === '/rest/v1/rpc/ndjc_merchant_appointment_list_page' &&
      request.postDataJSON()?.p_offset === 20
  })
  await page.locator('.ndjc-admin-appointments-list-layer').evaluate(el => { el.scrollTop = el.scrollHeight })
  await nextPage
  await expect.poll(() => f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_merchant_appointment_list_page' &&
    (r.body as any)?.p_offset === 20)).toBe(true)
  await expect(page.getByText('Outside date', { exact: true })).toHaveCount(0)
})
