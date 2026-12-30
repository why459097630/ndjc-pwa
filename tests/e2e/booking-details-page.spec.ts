import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

function addBooking(data: Awaited<ReturnType<typeof installBusinessFixture>>['data']) {
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  data.appointment_requests.push({
    id: 'details-page-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Details guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })
}

async function expectMerchantBookingHeaderLayout(page: import('@playwright/test').Page) {
  await expect.poll(() => page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('.ndjc-admin-appointments-header-wrap')
    const column = document.querySelector<HTMLElement>('.ndjc-admin-appointments-header-column')
    const list = document.querySelector<HTMLElement>('.ndjc-admin-appointments-list-layer')
    if (!header || !column || !list) return false
    const headerRect = header.getBoundingClientRect()
    const columnRect = column.getBoundingClientRect()
    return headerRect.bottom >= columnRect.bottom &&
      parseFloat(getComputedStyle(list).paddingTop) >= headerRect.height
  })).toBe(true)
}

test('Guest booking details open as a page and return to the list @MYBOOK-06', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  addBooking(fixture.data)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first().click()
  await expect(page.getByRole('heading', { name: 'Booking details' })).toBeVisible()
  await expect(page.locator('.ndjc-booking-details-page')).toBeVisible()
  await expect(page.locator('.ndjc-bookings-list-items')).toBeHidden()
  await expect(page.locator('.ndjc-bookings-filter-card-wrap')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'My bookings' })).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(page.locator('.ndjc-bookings-list-items').getByText('Test Haircut').first()).toBeVisible()
  await expect(page.locator('.ndjc-bookings-filter-card-wrap')).toBeVisible()
})

test('Guest booking workspace keeps its height and scroll position after returning from details', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  for (let index = 0; index < 24; index++) {
    fixture.data.appointment_requests.push({
      id: 'workspace-booking-' + index, store_id: fixtureStore, client_id: defaultGuestId,
      source_dish_id: 'dish-hair', service_title: 'Test Haircut ' + index, customer_name: 'Guest',
      preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
      booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'confirmed',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    })
  }
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  const list = page.locator('.ndjc-bookings-list')
  const header = page.locator('.ndjc-bookings-filter-card-wrap')
  await expect(list.locator('.ndjc-linked-catalog-item-card').first()).toBeVisible()
  const geometry = () => page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('.ndjc-bookings-filter-card')!
    const wrapper = document.querySelector<HTMLElement>('.ndjc-bookings-filter-card-wrap')!
    const list = document.querySelector<HTMLElement>('.ndjc-bookings-list')!
    return { content: header.getBoundingClientRect().bottom, bottom: wrapper.getBoundingClientRect().bottom,
      height: wrapper.getBoundingClientRect().height, scrollTop: list.scrollTop }
  })
  const fits = async () => {
    await expect.poll(async () => { const box = await geometry(); return box.bottom - box.content }).toBeGreaterThanOrEqual(7)
  }
  await fits()
  const expandedHeight = (await geometry()).height
  await list.evaluate(element => { element.scrollTop = 500 })
  await expect.poll(async () => (await geometry()).scrollTop).toBeGreaterThan(400)
  await expect.poll(async () => (await geometry()).height).toBeLessThan(expandedHeight - 30)
  await page.waitForTimeout(300)
  await fits()
  const before = await geometry()
  const index = await list.locator('.ndjc-linked-catalog-item-card').evaluateAll(cards => cards.findIndex(card => {
    const rect = card.getBoundingClientRect()
    const header = document.querySelector('.ndjc-bookings-filter-card-wrap')!.getBoundingClientRect()
    const list = document.querySelector('.ndjc-bookings-list')!.getBoundingClientRect()
    return rect.top > header.bottom + 8 && rect.bottom < list.bottom - 90
  }))
  expect(index).toBeGreaterThanOrEqual(0)
  await list.locator('.ndjc-linked-catalog-item-card').nth(index).click()
  await expect(page.getByRole('heading', { name: 'Booking details' })).toBeVisible()
  await page.waitForTimeout(300)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(header).toBeVisible()
  await fits()
  await expect.poll(async () => Math.abs((await geometry()).height - before.height)).toBeLessThan(2)
  await expect.poll(async () => Math.abs((await geometry()).scrollTop - before.scrollTop)).toBeLessThan(3)
  await list.evaluate(element => { element.scrollTop = 0 })
  await expect.poll(async () => Math.abs((await geometry()).height - expandedHeight)).toBeLessThan(2)
  await fits()
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible()
  await list.locator('.ndjc-linked-catalog-item-card').first().click()
  await expect(page.getByRole('heading', { name: 'Booking details' })).toBeVisible()
  await page.waitForTimeout(300)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(header).toBeVisible()
  await fits()
  await expect.poll(async () => Math.abs((await geometry()).height - expandedHeight)).toBeLessThan(2)
})

test('Merchant appointment details and reschedule share booking date and time controls @BOOKADMIN-07', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  addBooking(fixture.data)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await expectMerchantBookingHeaderLayout(page)
  await page.getByText('Test Haircut', { exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeVisible()
  await expect(page.locator('.ndjc-booking-details-page')).toBeVisible()
  const schedule = page.locator('.ndjc-appointment-reschedule-section')
  await expect(schedule).toBeVisible()
  await expect(schedule.getByRole('heading', { name: 'Schedule', exact: true })).toBeVisible()
  await expect(schedule.locator('.ndjc-appointment-date-row button[aria-pressed="true"]')).toHaveCount(1)
  await expect(schedule.getByRole('button', { name: '10:00', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(schedule.locator('.ndjc-appointment-date-row')).toBeVisible()
  await expect(schedule.locator('.ndjc-appointment-time-grid')).toBeVisible()
  await expect(schedule.getByRole('button', { name: 'Save new time' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await expectMerchantBookingHeaderLayout(page)
})
