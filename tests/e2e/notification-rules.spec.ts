import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const url = '/pwa/' + fixtureStore
const conversation = 'cloud:' + fixtureStore + ':' + defaultGuestId
const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Showcase navigation' })
const dot = (page: import('@playwright/test').Page, name: string) =>
  nav(page).getByRole('button', { name, exact: true }).locator('.ndjc-bottom-tab-dot')

function seedGuest(data: Record<string, Record<string, unknown>[]>) {
  const c = { store_id: fixtureStore, conversation_id: conversation, client_id: defaultGuestId,
    customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  data.chat_conversations.push(c)
  data.chat_thread_summaries.push({ ...c, display_name: 'Customer #1', last_preview: 'Merchant hello' })
  let time = Date.UTC(2026, 11, 1, 10, 0)
  const message = (id: string, role: string) => ({ ...c, id, role, direction: role === 'merchant' ? 'outbound' : 'inbound',
    text: id, plain_text: id, is_read: false, time_ms: ++time,
    created_at: new Date(time).toISOString() })
  data.chat_messages.push(message('Merchant hello', 'merchant'))
  return message
}

test('游客聊天红点、整段已读、失败重试和后台恢复', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const message = seedGuest(f.data)
  for (let i = 0; i < 45; i++) f.data.chat_messages.push(message('history-' + i, 'merchant'))
  f.data.chat_messages.push(message('Customer outgoing', 'client'))
  await page.goto(url)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await expect(dot(page, 'Chat')).toHaveCount(1, { timeout: 45000 })
  f.failNext('POST', '/rest/v1/rpc/ndjc_mark_conversation_read')
  await nav(page).getByRole('button', { name: 'Chat', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
  const incoming = () => f.data.chat_messages.filter(m => m.role === 'merchant')
  await expect.poll(() => incoming().every(m => m.is_read === true), { timeout: 45000 }).toBe(true)
  expect(f.data.chat_messages.find(m => m.text === 'Customer outgoing')?.is_read).toBe(false)
  f.data.chat_messages.push(message('Foreground new', 'merchant'))
  await expect.poll(() => f.data.chat_messages.find(m => m.text === 'Foreground new')?.is_read, { timeout: 45000 }).toBe(true)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  f.data.chat_messages.push(message('Background new', 'merchant'))
  // Allow the normal polling interval to run while the page is hidden.
  await page.waitForTimeout(12000)
  expect(f.data.chat_messages.find(m => m.text === 'Background new')?.is_read).toBe(false)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => f.data.chat_messages.find(m => m.text === 'Background new')?.is_read, { timeout: 45000 }).toBe(true)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  f.data.chat_messages.push(message('Outside chat', 'merchant'))
  await page.reload()
  await expect(dot(page, 'Chat')).toHaveCount(1)
  expect(f.data.chat_messages.find(m => m.text === 'Outside chat')?.is_read).toBe(false)
})

test('商家入口按未读会话计数，列表按消息计数，打开只清除对应会话', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedGuest(f.data)
  const first = f.data.chat_conversations[0]
  const second = { ...first, conversation_id: 'second-conversation', client_id: 'second-client', customer_seq: 2 }
  f.data.chat_conversations.push(second)
  f.data.chat_thread_summaries.push({ ...second, display_name: 'Customer #2', last_preview: 'Second message' })
  const base = { ...first, role: 'client', direction: 'inbound', is_read: false,
    created_at: '2026-12-01T10:00:00Z', time_ms: Date.UTC(2026, 11, 1, 10) }
  f.data.chat_messages.push({ ...base, id: 'First incoming', text: 'First incoming', plain_text: 'First incoming' },
    { ...base, id: 'First another', text: 'First another', plain_text: 'First another' },
    { ...base, ...second, id: 'Second message', text: 'Second message', plain_text: 'Second message' })
  await page.goto(url)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await signIn(page)
  await expect(page.getByText('2 unread conversations', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Messages/ }).click()
  await expect(page.locator('.ndjc-merchant-thread-unread')).toHaveCount(2)
  await page.getByText('Customer #1', { exact: true }).first().click()
  await expect.poll(() => f.data.chat_messages.filter(m => m.conversation_id === conversation && m.role === 'client').every(m => m.is_read === true)).toBe(true)
  expect(f.data.chat_messages.find(m => m.id === 'Second message')?.is_read).toBe(false)
  f.data.chat_messages.push({ ...base, id: 'First live', text: 'First live', plain_text: 'First live' })
  await expect.poll(() => f.data.chat_messages.find(m => m.id === 'First live')?.is_read, { timeout: 45000 }).toBe(true)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.ndjc-merchant-thread-unread')).toHaveCount(1)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByText('1 unread conversation', { exact: true })).toBeVisible()
})

test('游客预约改期产生新提醒，自行取消不产生提醒，公告独立已读', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10)
  const booking = { id: 'booking-notice', store_id: fixtureStore, client_id: defaultGuestId, service_title: 'Test Haircut',
    preferred_date: date, preferred_time: '10:00', status: 'confirmed', cancelled_by: null as string | null }
  f.data.appointment_requests.push(booking)
  await page.goto(url)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await expect(dot(page, 'Bookings')).toHaveCount(1, { timeout: 45000 })
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Bookings', exact: true }).click()
  const receipts = () => f.data.fixture_notification_receipts || []
  await expect.poll(() => receipts().filter(r => r.kind === 'booking').length).toBe(1)
  await nav(page).getByRole('button', { name: 'Updates', exact: true }).click()
  await expect.poll(() => receipts().filter(r => r.kind === 'announcement').length).toBe(1)
  booking.preferred_time = '11:00'
  f.data.announcements.push({ id: 'new-notice', store_id: fixtureStore, title: 'New notice', body: 'New', status: 'published' })
  await page.reload()
  await expect(dot(page, 'Bookings')).toHaveCount(1, { timeout: 45000 })
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Bookings', exact: true }).click()
  await expect.poll(() => receipts().filter(r => r.kind === 'booking').length).toBe(2)
  booking.status = 'cancelled'
  booking.cancelled_by = 'customer'
  await page.reload()
  await expect(dot(page, 'Bookings')).toHaveCount(0)
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Updates', exact: true }).click()
  await expect.poll(() => receipts().filter(r => r.kind === 'announcement').length).toBe(2)
  await nav(page).getByRole('button', { name: 'Store', exact: true }).click()
  await expect(dot(page, 'Updates')).toHaveCount(0)
})

test('商家待处理预约按处理结果减少，取消后通知游客', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10)
  for (let i = 0; i < 2; i++) {
    f.data.appointment_requests.push({ id: 'pending-' + i, store_id: fixtureStore, client_id: defaultGuestId,
      source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Guest ' + i,
      customer_contact: 'guest@example.test', preferred_date: date, preferred_time: i ? '11:00' : '10:00',
      booking_start_local: date + (i ? 'T11:00:00' : 'T10:00:00'),
      booking_end_local: date + (i ? 'T11:30:00' : 'T10:30:00'),
      booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'pending',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  }
  await page.goto(url)
  await signIn(page)
  await expect(page.getByText('2 pending bookings', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Appointments/ }).click()
  await page.locator('.ndjc-admin-appointments-list-items').getByRole('button', { name: /Test Haircut.*10:00/ }).click()
  await page.getByRole('button', { name: 'Merchant canceled', exact: true }).click()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.getByRole('dialog', { name: 'Cancel this appointment?' }).getByRole('button', { name: 'Cancel appointment' }).click()
  await expect.poll(() => f.data.appointment_requests[0].status).toBe('cancelled')
  await expect.poll(() => f.requests.filter(r => r.path.endsWith('/send_push') &&
    (r.body as { type?: string })?.type === 'appointment_status').length).toBe(1)
  await expect(page.getByRole('heading', { name: 'Appointment details' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Appointments', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('1 pending booking', { exact: true })).toBeVisible()
})

test('同一游客在另一设备读取后同步聊天和公告回执', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  seedGuest(f.data)
  const otherContext = await browser.newContext({ serviceWorkers: 'block' })
  const otherFixture = await installBusinessFixture(otherContext, { sharedData: f.data })
  const other = await otherContext.newPage()
  try {
    await Promise.all([page.goto(url), other.goto('http://127.0.0.1:3100' + url)])
    await expect(dot(page, 'Chat')).toHaveCount(1, { timeout: 45000 })
    await expect(dot(other, 'Chat')).toHaveCount(1, { timeout: 45000 })
    await expect(dot(other, 'Updates')).toHaveCount(1, { timeout: 45000 })
    await nav(page).getByRole('button', { name: 'Chat', exact: true }).click()
    await expect.poll(() => f.data.chat_messages[0].is_read).toBe(true)
    const beforeChat = otherFixture.requests.filter(r => r.path === '/rest/v1/chat_messages').length
    await other.reload()
    await expect.poll(() => otherFixture.requests.filter(r => r.path === '/rest/v1/chat_messages').length, { timeout: 45000 }).toBeGreaterThan(beforeChat)
    await expect(dot(other, 'Chat')).toHaveCount(0, { timeout: 45000 })
    await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
    await nav(page).getByRole('button', { name: 'Updates', exact: true }).click()
    await expect.poll(() => (f.data.fixture_notification_receipts || []).some(r => r.kind === 'announcement')).toBe(true)
    const beforeNotice = otherFixture.requests.filter(r => r.path.endsWith('/ndjc_notification_receipts')).length
    await other.reload()
    await expect.poll(() => otherFixture.requests.filter(r => r.path.endsWith('/ndjc_notification_receipts')).length, { timeout: 45000 }).toBeGreaterThan(beforeNotice)
    await expect(dot(other, 'Updates')).toHaveCount(0, { timeout: 45000 })
  } finally { await otherContext.close() }
})

test('商家保持登录时游客公告和预约已读写入并在返回首页后保持', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10)
  f.data.announcements.push({ id: 'dual-notice', store_id: fixtureStore,
    title: 'Dual notice', body: 'Notice', status: 'published' })
  f.data.appointment_requests.push({ id: 'dual-booking', store_id: fixtureStore, client_id: defaultGuestId,
    service_title: 'Test Haircut', preferred_date: date, preferred_time: '10:00', status: 'confirmed' })
  await page.goto(url)
  await signIn(page)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Updates' }).click()
  const receipts = () => f.data.fixture_notification_receipts || []
  await expect.poll(() => receipts().some(r => r.key === 'dual-notice')).toBe(true)
  await nav(page).getByRole('button', { name: 'Store' }).click()
  await expect(dot(page, 'Updates')).toHaveCount(0)
  await expect(dot(page, 'Bookings')).toHaveCount(1)
  await nav(page).getByRole('button', { name: 'Bookings' }).click()
  await expect.poll(() => receipts().some(r => r.kind === 'booking')).toBe(true)
  await nav(page).getByRole('button', { name: 'Store' }).click()
  await expect(dot(page, 'Bookings')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await expect(dot(page, 'Updates')).toHaveCount(0)
  await expect(dot(page, 'Bookings')).toHaveCount(0)
})

test('商家登录后点击游客聊天通知仍打开游客身份', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  seedGuest(f.data)
  await page.goto(url)
  await signIn(page)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.evaluate(({ store, conversationId, guest }) => {
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: {
      type: 'NDJC_PUSH_ROUTE', payload: { store_id: store, push_type: 'chat_message',
        open_as: 'client', conversation_id: conversationId, target_client_id: guest, push_route_source: 'notification_click' }
    } }))
  }, { store: fixtureStore, conversationId: conversation, guest: defaultGuestId })
  const input = page.getByRole('textbox', { name: 'Message', exact: true })
  await expect(input).toBeVisible({ timeout: 45000 })
  await input.fill('Guest reply after notification')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.find(m => m.text === 'Guest reply after notification')?.role)
    .toBe('client')
})

test('商家登录时公告回执失败重试，返回首页和刷新后红点保持消除', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.announcements.push({ id: 'retry-notice', store_id: fixtureStore,
    title: 'Retry notice', body: 'Notice', status: 'published' })
  let failed = 0
  await context.route('https://ndjc-test.invalid/rest/v1/rpc/ndjc_notification_receipts', async route => {
    const request = route.request()
    if (request.method() === 'POST' && request.postDataJSON().p_mark &&
        request.postDataJSON().p_kind === 'announcement' && failed === 0) {
      failed++
      return route.fulfill({ status: 503, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-headers': '*'
      }, contentType: 'application/json', body: '{"message":"Temporary failure"}' })
    }
    return route.fallback()
  })
  await page.goto(url)
  await signIn(page)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Updates', exact: true }).click()
  await expect.poll(() => failed).toBe(1)
  await expect.poll(() => (f.data.fixture_notification_receipts || []).some(r => r.key === 'retry-notice'),
    { timeout: 20000 }).toBe(true)
  await nav(page).getByRole('button', { name: 'Store', exact: true }).click()
  await expect(dot(page, 'Updates')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible({ timeout: 45000 })
  await expect(dot(page, 'Updates')).toHaveCount(0)
  f.data.announcements.push({ id: 'later-notice', store_id: fixtureStore,
    title: 'Later notice', body: 'Later', status: 'published' })
  await page.reload()
  await expect(dot(page, 'Updates')).toHaveCount(1, { timeout: 45000 })
})

test('同一页面保留商家登录，游客发消息后商家回复并各自读取', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto(url)
  await signIn(page)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await nav(page).getByRole('button', { name: 'Chat', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Message', exact: true })
  await input.fill('Guest on shared device')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.find(m => m.plain_text === 'Guest on shared device')?.role).toBe('client')
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
  await expect(page.getByText('1 unread conversation', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Messages/ }).click()
  await page.getByText('Customer #1', { exact: true }).first().click()
  await expect.poll(() => f.data.chat_messages.find(m => m.plain_text === 'Guest on shared device')?.is_read).toBe(true)
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Merchant on shared device')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => f.data.chat_messages.find(m => m.plain_text === 'Merchant on shared device')?.role).toBe('merchant')
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  await expect(dot(page, 'Chat')).toHaveCount(1, { timeout: 45000 })
  await nav(page).getByRole('button', { name: 'Chat', exact: true }).click()
  await expect(page.getByText('Merchant on shared device', { exact: true })).toBeVisible()
  await expect.poll(() => f.data.chat_messages.find(m => m.plain_text === 'Merchant on shared device')?.is_read).toBe(true)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Home' }).click()
  await expect(dot(page, 'Chat')).toHaveCount(0)
})
