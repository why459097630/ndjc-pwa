import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('商家预约提示统计全部待处理预约，顾客打开预约后查看全部状态', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  for (let i = 0; i < 25; i++) f.data.appointment_requests.push({
    id: 'pending-' + i, store_id: fixtureStore, client_id: defaultGuestId, customer_name: 'Guest ' + i,
    service_title: 'Test Haircut', preferred_date: date, preferred_time: '10:00', status: 'pending',
    created_at: new Date(Date.now() + i * 1000).toISOString()
  })
  for (let i = 0; i < 24; i++) f.data.appointment_requests.push({
    id: 'confirmed-' + i, store_id: fixtureStore, client_id: defaultGuestId,
    service_title: 'Test Haircut', preferred_date: date, preferred_time: '11:00', status: 'confirmed'
  })
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await expect(page.getByText('25 pending bookings', { exact: true })).toBeVisible()
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect.poll(() => guest.evaluate(() => Object.entries(localStorage)
      .filter(([key]) => key.includes('booking_status_alerts_seen'))
      .map(([, value]) => value).join(''))).toContain('confirmed-23:Confirmed')
  } finally { await gc.close() }
})

test('短暂切回前台不会重新加载商品列表', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const count = () => f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits').length
  await expect.poll(count).toBeGreaterThan(0)
  await page.waitForLoadState('networkidle')
  const before = count()
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ndjc:showcase-app-lifecycle', {
    detail: { phase: 'foreground', shouldRecoverFromBackground: false }
  })))
  await page.waitForTimeout(700)
  expect(count()).toBe(before)
})

test('@THREADS-05 商家聊天入口统计全部未读会话且同一会话只计一次', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  for (let i = 0; i < 26; i++) f.data.chat_messages.push({
    id: 'message-' + i, store_id: fixtureStore, conversation_id: 'conversation-' + (i < 25 ? i : 0),
    role: 'client', is_read: false
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await expect(page.getByText('25 unread conversations', { exact: true })).toBeVisible()
})
