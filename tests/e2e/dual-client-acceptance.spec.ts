import { selectDate } from './date-picker-helper'
import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const guestA = '00000000-0000-4000-8000-000000000002'
const guestB = '00000000-0000-4000-8000-000000000003'

test('顾客和商家分别发送消息并在刷新后看到同一会话 @CHAT-01 @SYNC-02', async ({ browser, context, page }) => {
  const merchant = await installBusinessFixture(context)
  const guestContext = await browser.newContext()
  await installBusinessFixture(guestContext, { guestId: guestA, sharedData: merchant.data })
  const guest = await guestContext.newPage()
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await guest.getByRole('textbox', { name: 'Message', exact: true }).fill('Hello from guest A')
    await guest.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => merchant.data.chat_messages.some(r => r.text === 'Hello from guest A')).toBe(true)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Messages/ }).click()
    await page.getByText('Customer #1', { exact: true }).first().click()
    await expect(page.getByText('Hello from guest A', { exact: true })).toBeVisible()
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Reply from store')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => merchant.data.chat_messages.filter(r => r.text === 'Reply from store').length).toBe(1)
    await guest.reload()
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(guest.getByText('Reply from store', { exact: true })).toBeVisible()
    expect(merchant.data.chat_messages.filter(r => r.text === 'Hello from guest A')).toHaveLength(1)
  } finally { await guestContext.close() }
})

function seedBookings(data: Record<string, Record<string, unknown>[]>) {
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const now = new Date().toISOString()
  const row = (id: string, client: string, title: string, time: string) => ({
    id, store_id: fixtureStore, client_id: client, source_dish_id: 'dish-hair',
    customer_name: title, customer_contact: client + '@example.test', service_title: title,
    preferred_date: date, preferred_time: time, booking_start_local: date + 'T' + time + ':00',
    booking_end_local: date + 'T' + (time === '10:00' ? '10:30' : '12:30') + ':00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'confirmed', created_at: now, updated_at: now
  })
  data.appointment_requests.push(row('booking-a', guestA, 'Service A', '10:00'), row('booking-b', guestB, 'Private B', '12:00'))
  return date
}

test('顾客预约归属、商家改期与顾客取消核对 @MYBOOK-01 @MYBOOK-02 @MYBOOK-04 @BOOKADMIN-01', async ({ browser, context, page }) => {
  test.setTimeout(120_000)
  const merchant = await installBusinessFixture(context)
  const date = seedBookings(merchant.data)
  const a = await browser.newContext(), b = await browser.newContext()
  await installBusinessFixture(a, { guestId: guestA, sharedData: merchant.data })
  await installBusinessFixture(b, { guestId: guestB, sharedData: merchant.data })
  const pa = await a.newPage(), pb = await b.newPage()
  const open = async (p: typeof pa) => {
    await p.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await p.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  }
  try {
    await Promise.all([open(pa), open(pb)])
    await expect(pa.locator('.ndjc-bookings-list-items').getByText('Service A', { exact: true }).first()).toBeVisible()
    await expect(pa.getByText('Private B', { exact: true })).toHaveCount(0)
    await expect(pb.getByText('Private B', { exact: true }).first()).toBeVisible()
    await expect(pb.getByText('Service A', { exact: true })).toHaveCount(0)
    await pa.getByText('Service A', { exact: true }).first().click()
    await expect(pa.getByRole('button', { name: 'Reschedule booking' })).toHaveCount(0)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByText('Service A', { exact: true }).first().click()
    await page.getByRole('button', { name: 'Reschedule booking' }).click()
    await page.getByRole('button', { name: '11:00', exact: true }).click()
    await page.getByRole('button', { name: 'Save new time' }).click()
    await expect.poll(() => merchant.data.appointment_requests[0].preferred_time).toBe('11:00')
    await page.getByRole('button', { name: 'Day', exact: true }).click()
    await selectDate(page, page.getByLabel('Go to date'), date)
    await expect(page.getByRole('button', { name: /Service A, Service A/ })).toBeVisible()
    await page.getByRole('button', { name: 'Week', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Scrollable booking calendar' })).toBeVisible()
    await pa.reload()
    await pa.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await pa.locator('.ndjc-bookings-list-items').getByText('Service A', { exact: true }).first().click()
    await pa.getByRole('checkbox', { name: 'Cancel this booking' }).click()
    await pa.getByRole('button', { name: 'Submit change' }).click()
    await pa.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect.poll(() => merchant.data.appointment_requests[0].status).toBe('cancelled')
    expect(merchant.data.appointment_requests[1].status).toBe('confirmed')
    await expect(pb.getByText('Private B', { exact: true }).first()).toBeVisible()
  } finally { await Promise.allSettled([a.close(), b.close()]) }
})

test('两端修改商户资料时拒绝过期版本并显示最新内容 @SYNC-02', async ({ browser, context, page }) => {
  const first = await installBusinessFixture(context)
  const secondContext = await browser.newContext()
  await installBusinessFixture(secondContext, { sharedData: first.data, guestId: guestB })
  const second = await secondContext.newPage()
  try {
    await Promise.all([page.goto('/pwa/' + fixtureStore), second.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)])
    await Promise.all([signIn(page), signIn(second)])
    await Promise.all([page.getByRole('button', { name: /^Store settings/ }).click(),
      second.getByRole('button', { name: /^Store settings/ }).click()])
    await page.getByPlaceholder('Enter store title').fill('First client title')
    await second.getByPlaceholder('Enter store title').fill('Second client title')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(() => first.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('First client title')
    await second.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(second.getByText(/Store profile changed or is no longer writable/).first()).toBeVisible()
    await expect(second.getByPlaceholder('Enter store title')).toHaveValue('Second client title')
    expect(first.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('First client title')
    await page.goto('/pwa/' + fixtureStore)
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
    await expect(page.getByText('First client title', { exact: true }).first()).toBeVisible()
    expect(first.data.store_profiles.find(r => r.store_id !== fixtureStore)?.title).toBe('Other Studio')
  } finally { await secondContext.close() }
})

test('离线保存不写入云端且恢复后可重试 @SYNC-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Offline draft')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(/offline|reconnect/i).first()).toBeVisible()
  expect(f.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('Test Studio')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('Offline draft')
})
