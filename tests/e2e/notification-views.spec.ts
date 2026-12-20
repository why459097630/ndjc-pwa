import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('游客打开预约和公告后记录全部已查看，新增提醒仍未查看', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  for (let i = 0; i < 25; i++) f.data.appointment_requests.push({
    id: 'confirmed-' + i, store_id: fixtureStore, client_id: defaultGuestId,
    service_title: 'Test Haircut', preferred_date: date, preferred_time: '10:00', status: 'confirmed'
  })
  for (let i = 0; i < 25; i++) f.data.announcements.push({
    id: 'announcement-' + i, store_id: fixtureStore, title: 'Update ' + i,
    body: 'Notice ' + i, status: 'published'
  })
  await page.goto('/pwa/' + fixtureStore)
  const nav = page.getByRole('navigation', { name: 'Showcase navigation' })
  await nav.getByRole('button', { name: 'Bookings' }).click()
  const receipts = () => f.data.fixture_notification_receipts || []
  await expect.poll(() => receipts().filter(r => r.kind === 'booking').length).toBe(25)
  await nav.getByRole('button', { name: 'Updates' }).click()
  await expect.poll(() => receipts().filter(r => r.kind === 'announcement').length).toBe(26)
  f.data.announcements.push({ id: 'new-announcement', store_id: fixtureStore,
    title: 'New update', body: 'New notice', status: 'published' })
  const before = f.requests.filter(r => r.path === '/rest/v1/announcements').length
  await page.evaluate(store => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'NDJC_NOTIFICATION_RECEIVED', store_id: store, push_type: 'announcement' }
  })), fixtureStore)
  await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/announcements').length).toBeGreaterThan(before)
  expect(receipts().some(r => r.key === 'new-announcement')).toBe(false)
  await page.reload()
  await expect.poll(() => f.requests.some(r => r.path === '/rest/v1/rpc/ndjc_notification_receipts')).toBe(true)
  expect(receipts().some(r => r.key === 'new-announcement')).toBe(false)
  await nav.getByRole('button', { name: 'Updates' }).click()
  await expect.poll(() => receipts().some(r => r.key === 'new-announcement')).toBe(true)
})
