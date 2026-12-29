import { expect, test, type Page } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'
import { buildNdjcProductSharePayload } from '../../src/features/feature-showcase-web/chat/showcaseChatDomain'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Showcase navigation' })
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).click()
async function screen(page: Page, name: string) {
  await expect.poll(() => page.evaluate(() => (window as any).__ndjc_showcase_current_screen__)).toBe(name)
  await expect.poll(() => page.evaluate(() => history.state?.__ndjc_showcase_navigation__?.screen)).toBe(name)
}
async function swipe(page: Page) {
  await page.evaluate(() => {
    const target = document.body
    for (const [type, x] of [['touchstart', 40], ['touchmove', 150], ['touchend', 150]] as const) {
      const touch = new Touch({ identifier: 1, target, clientX: x, clientY: 200 })
      target.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch]
      }))
    }
  })
}
async function goBack(page: Page, method: 'button' | 'gesture' | 'browser') {
  if (method === 'button') await back(page)
  else if (method === 'gesture') await swipe(page)
  else await page.evaluate(() => history.back())
}

for (const tab of ['Store', 'Bookings', 'Saved'] as const) {
  for (const method of ['button', 'gesture', 'browser'] as const) {
    test('详情进入 ' + tab + ' 后通过 ' + method + ' 返回详情', async ({ context, page }) => {
      await installBusinessFixture(context)
      await page.goto('/pwa/' + fixtureStore)
      await page.getByText('Test Haircut', { exact: true }).click()
      await screen(page, 'Detail')
      await nav(page).getByRole('button', { name: tab, exact: true }).click()
      await screen(page, tab === 'Store' ? 'StoreProfileView' : tab === 'Bookings' ? 'CustomerBookings' : 'Favorites')
      await goBack(page, method)
      await screen(page, 'Detail')
      await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
      await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
      await back(page)
      await screen(page, 'Home')
    })
  }
}

for (const method of ['button', 'browser'] as const) {
  test('重复切换底栏按访问顺序返回：' + method, async ({ context, page }) => {
    await installBusinessFixture(context)
    await page.goto('/pwa/' + fixtureStore)
    await page.getByText('Test Haircut', { exact: true }).click()
    await screen(page, 'Detail')
    for (const [tab, name] of [['Updates', 'Announcements'], ['Bookings', 'CustomerBookings'], ['Updates', 'Announcements']]) {
      await nav(page).getByRole('button', { name: tab, exact: true }).click()
      await screen(page, name)
    }
    for (const name of ['CustomerBookings', 'Announcements', 'Detail', 'Home']) {
      await goBack(page, method)
      await screen(page, name)
      if (name === 'Detail') await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
    }
  })
}

test('聊天打开另一商品后逐级恢复原商品', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const thread = { store_id: fixtureStore, conversation_id: 'cloud:' + fixtureStore + ':' + defaultGuestId,
    client_id: defaultGuestId, customer_seq: 1, last_message_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }
  f.data.chat_conversations.push(thread)
  const text = buildNdjcProductSharePayload({
    dishId: 'dish-care', title: 'Test Facial', price: '$40', originalPriceText: null,
    discountPriceText: null, imageUrl: null, isRecommended: false
  })
  f.data.chat_messages.push({ ...thread, id: 'shared-care', role: 'client', direction: 'inbound',
    text, plain_text: text, created_at: '2026-12-01T10:00:00Z', time_ms: 1796119200000 })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await nav(page).getByRole('button', { name: 'Chat' }).click()
  await screen(page, 'Chat')
  const shared = page.locator('.ndjc-product-card-bubble').getByText('Test Facial', { exact: true })
  await expect(shared).toBeVisible()
  await shared.click()
  await screen(page, 'Detail')
  await expect(page.getByText('Test Facial', { exact: true }).first()).toBeVisible()
  await page.evaluate(() => history.back())
  await screen(page, 'Chat')
  await expect(shared).toBeVisible()
  await page.evaluate(() => history.back())
  await screen(page, 'Detail')
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
  await back(page)
  await screen(page, 'Home')
})

test('首页按钮清空访问路径，登录后的返回不重开登录', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await nav(page).getByRole('button', { name: 'Saved' }).click()
  await screen(page, 'Favorites')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await screen(page, 'Home')
  await signIn(page)
  await screen(page, 'Admin')
  await back(page)
  await screen(page, 'Home')
})

test('通知直达公告后返回首页', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test')
  await screen(page, 'Announcements')
  await expect(page.getByText('Test announcement body', { exact: true }).first()).toBeVisible()
  await page.evaluate(() => history.back())
  await screen(page, 'Home')
})
