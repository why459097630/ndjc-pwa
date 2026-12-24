import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('G-X68 G-NAV-02 首页底栏入口和返回在两种视口保持可用', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  for (const name of ['Store', 'Chat', 'Bookings', 'Updates', 'Saved']) {
    await page.goto('/pwa/' + fixtureStore)
    const nav = page.getByRole('navigation', { name: 'Showcase navigation' })
    await nav.getByRole('button', { name, exact: true }).click()
    if (name === 'Chat') {
      await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
    } else {
      await expect(nav.getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'page')
    }
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth
    }))
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width)
  }
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
})

test('G-NAV-01 G-NAV-03 G-X69 弹窗键盘取消和编辑离开返回', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Uncommitted title')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Stay' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Uncommitted title')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await dialog.getByRole('button', { name: 'Discard' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^Store settings/ })).toBeVisible()
  expect(f.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('Test Studio')
})

test('G-X71 通知预约定位只显示本人记录', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  const base = { store_id: fixtureStore, source_dish_id: 'dish-hair', service_title: 'Test Haircut',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'confirmed', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  f.data.appointment_requests.push(
    { ...base, id: 'own-booking', client_id: defaultGuestId, customer_name: 'Own guest' },
    { ...base, id: 'private-booking', client_id: '00000000-0000-4000-8000-000000000003', customer_name: 'Private guest' }
  )
  const url = '/pwa/' + fixtureStore + '?push_type=appointment_status&open_as=customer&appointment_id='
  await page.goto(url + 'own-booking')
  await expect(page.getByText('Own guest', { exact: true }).first()).toBeVisible()
  await page.goto(url + 'private-booking')
  await expect(page.getByText('Private guest', { exact: true })).toHaveCount(0)
  expect(f.requests.filter(r => r.path === '/rest/v1/appointment_requests').every(r =>
    r.query.includes(defaultGuestId))).toBeTruthy()
})

test('G-X75 切换商户后旧请求不覆盖新商户数据', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.delayNext('POST', '/rest/v1/rpc/ndjc_public_catalog_with_deposits', 1800)
  await page.goto('/pwa/' + fixtureStore, { waitUntil: 'domcontentloaded' })
  await expect.poll(() => f.requests.some(r => r.method === 'POST' && r.path === '/rest/v1/rpc/ndjc_public_catalog_with_deposits')).toBeTruthy()
  await page.goto('/pwa/store_test_000002', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Other Service', { exact: true })).toBeVisible()
  await page.waitForTimeout(2000)
  await expect(page.getByText('Other Service', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
})

test('G-PRIV-02 @PRIV-02 两个访客浏览器的预约和聊天互不显示', async ({ browser, context }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  const base = { store_id: fixtureStore, source_dish_id: 'dish-hair', service_title: 'Test Haircut',
    preferred_date: date, preferred_time: '10:00', booking_start_local: date + 'T10:00:00',
    booking_end_local: date + 'T10:30:00', booking_time_zone: 'UTC', status: 'confirmed',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  f.data.appointment_requests.push(
    { ...base, id: 'private-a', client_id: '00000000-0000-4000-8000-000000000002', customer_contact: 'a@example.test' },
    { ...base, id: 'private-b', client_id: '00000000-0000-4000-8000-000000000003', customer_contact: 'b@example.test' }
  )
  const a = await browser.newContext({ serviceWorkers: 'block' }), b = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(a, { guestId: '00000000-0000-4000-8000-000000000002', sharedData: f.data })
  await installBusinessFixture(b, { guestId: '00000000-0000-4000-8000-000000000003', sharedData: f.data })
  const pa = await a.newPage(), pb = await b.newPage()
  try {
    const openChat = async (p: import('@playwright/test').Page) => {
      await p.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
      await expect(p.getByText('Test Haircut', { exact: true })).toBeVisible()
      await p.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
      await expect(p.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
    }
    await openChat(pa)
    await pa.getByRole('textbox', { name: 'Message', exact: true }).fill('Private message A')
    await pa.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => f.data.chat_messages.some(r => r.plain_text === 'Private message A')).toBeTruthy()
    await openChat(pb)
    await pb.reload()
    await pb.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(pb.getByText('Private message A', { exact: true })).toHaveCount(0)
    await openChat(pa)
    await expect(pa.getByText('Private message A', { exact: true })).toBeVisible()
    await pa.reload()
    await pa.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
    await expect(pa.getByText('Private message A', { exact: true })).toBeVisible()
    await expect(pa.getByText('Private message A', { exact: true })).toHaveCount(1)
    await pa.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await pa.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await pb.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await pb.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect(pa.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(1)
    await expect(pb.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true })).toHaveCount(1)
    await pa.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
    await pb.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
    await expect(pa.getByText('a@example.test', { exact: true })).toBeVisible()
    await expect(pb.getByText('b@example.test', { exact: true })).toBeVisible()
    await expect(pa.getByText('b@example.test', { exact: true })).toHaveCount(0)
    await expect(pb.getByText('a@example.test', { exact: true })).toHaveCount(0)
  } finally { await Promise.allSettled([a.close(), b.close()]) }
})


test('G-SYNC-02 两端同时保存资料时拒绝旧版本', async ({ browser, context, page }) => {
  test.setTimeout(120000)
  const f = await installBusinessFixture(context)
  const other = await browser.newContext({ serviceWorkers: 'block' })
  const f2 = await installBusinessFixture(other, { sharedData: f.data })
  const second = await other.newPage()
  try {
    for (const p of [page, second]) {
      await p.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
      await signIn(p)
      await p.getByRole('button', { name: /^Store settings/ }).click()
      await expect(p.getByPlaceholder('Enter store title')).toHaveValue('Test Studio')
      await p.getByPlaceholder('Enter store title').fill(p === page ? 'First device' : 'Second device')
    }
    if (!(await page.getByPlaceholder('Enter store title').count())) {
      await page.goto('/pwa/' + fixtureStore)
      await signIn(page)
      await page.getByRole('button', { name: /^Store settings/ }).click()
      await page.getByPlaceholder('Enter store title').fill('First device')
    }
    const release = f.holdNext('PATCH', '/rest/v1/store_profiles')
    try {
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect.poll(() => f.requests.some(r => r.method === 'PATCH' && r.path === '/rest/v1/store_profiles')).toBeTruthy()
      await second.getByRole('button', { name: 'Save', exact: true }).click()
      await expect.poll(() => f.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('Second device')
    } finally { release() }
    await expect(page.getByText(/Store profile changed or is no longer writable/).first()).toBeVisible()
    await expect(page.getByPlaceholder('Enter store title')).toHaveValue('First device')
    expect(f2.requests.some(r => r.method === 'PATCH' && r.path === '/rest/v1/store_profiles')).toBeTruthy()
    await second.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await second.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
    await expect(second.getByText('Second device', { exact: true })).toBeVisible()
  } finally { await other.close() }
})
