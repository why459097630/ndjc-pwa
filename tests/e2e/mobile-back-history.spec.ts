import { expect, test, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function recordScreens(page: Page) {
  await page.addInitScript(() => {
    const screens: string[] = []
    ;(window as any).__navigationAudit = screens
    window.addEventListener('ndjc:showcase-screen-change', event => {
      screens.push((event as CustomEvent<{ screen: string }>).detail.screen)
    })
  })
}

async function screen(page: Page, name: string) {
  await expect.poll(() => page.evaluate(() => (window as any).__ndjc_showcase_current_screen__)).toBe(name)
}

async function clearScreens(page: Page) {
  await page.evaluate(() => { (window as any).__navigationAudit.length = 0 })
}

async function expectNoHome(page: Page) {
  expect(await page.evaluate(() => (window as any).__navigationAudit)).not.toContain('Home')
}

async function swipeBack(page: Page) {
  await page.evaluate(() => {
    const target = document.body
    const send = (type: string, x: number) => {
      const touch = new Touch({ identifier: 1, target, clientX: x, clientY: 200 })
      target.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch], changedTouches: [touch]
      }))
    }
    send('touchstart', 40)
    send('touchmove', 150)
    send('touchend', 150)
  })
}

for (const method of ['gesture', 'system'] as const) {
  test('预约返回商品不经过 Home：' + method, async ({ context, page }) => {
    await installBusinessFixture(context)
    await recordScreens(page)
    await page.goto('/pwa/' + fixtureStore)
    await page.getByText('Test Haircut', { exact: true }).click()
    await screen(page, 'Detail')
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await screen(page, 'Appointments')
    await clearScreens(page)
    if (method === 'gesture') await swipeBack(page)
    else await page.evaluate(() => history.back())
    await screen(page, 'Detail')
    await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
    await expect.poll(() => page.evaluate(() =>
      history.state?.__ndjc_showcase_navigation__?.screen)).toBe('Detail')
    await expectNoHome(page)

    await clearScreens(page)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await screen(page, 'Home')
    await expect.poll(() => page.evaluate(() =>
      history.state?.__ndjc_showcase_navigation__?.screen)).toBe('Home')
  })
}

test('聊天返回商品及连续系统返回保持正确顺序', async ({ context, page }) => {
  await installBusinessFixture(context)
  await recordScreens(page)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await screen(page, 'Detail')
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
  await screen(page, 'Chat')
  await clearScreens(page)
  await page.evaluate(() => history.back())
  await screen(page, 'Detail')
  await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
  await expectNoHome(page)
  await expect.poll(() => page.evaluate(() =>
    history.state?.__ndjc_showcase_navigation__?.screen)).toBe('Detail')
  await page.evaluate(() => history.back())
  await screen(page, 'Home')
})

test('系统返回编辑确认后保留草稿，丢弃后回工作区', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.appointment_settings.push({
    store_id: fixtureStore, enabled: true, store_time_zone: 'America/New_York',
    available_start_time: '09:00', available_end_time: '17:00', updated_at: '2026-01-01T00:00:00Z'
  })
  await recordScreens(page)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await screen(page, 'AdminBookingSettings')
  await page.getByRole('button', { name: 'Use device time zone' }).click()
  await clearScreens(page)
  await page.evaluate(() => history.back())
  const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Stay' }).click()
  await screen(page, 'AdminBookingSettings')
  await expect.poll(() => page.evaluate(() =>
    history.state?.__ndjc_showcase_navigation__?.screen)).toBe('AdminBookingSettings')
  await expectNoHome(page)
  await page.evaluate(() => history.back())
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await screen(page, 'Admin')
  await expect.poll(() => page.evaluate(() =>
    history.state?.__ndjc_showcase_navigation__?.screen)).toBe('Admin')
  await expectNoHome(page)
})

test('从聊天再次打开商品后按访问顺序返回', async ({ context, page }) => {
  await installBusinessFixture(context)
  await recordScreens(page)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await screen(page, 'Detail')
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Chat' }).click()
  await screen(page, 'Chat')
  const product = page.locator('.ndjc-pending-product-bar').getByText('Test Haircut', { exact: true })
  await expect(product).toBeVisible()
  await product.click()
  await screen(page, 'Detail')
  await expect.poll(() => page.evaluate(() =>
    history.state?.__ndjc_showcase_navigation__?.index)).toBe(3)
  await clearScreens(page)
  await page.evaluate(() => history.back())
  await screen(page, 'Chat')
  await expectNoHome(page)
  await page.evaluate(() => history.back())
  await screen(page, 'Detail')
  await expectNoHome(page)
  await page.evaluate(() => history.back())
  await screen(page, 'Home')
})
