import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('安装清单包含当前商户启动路径和图标 @PWA-01', async ({ request }) => {
  const response = await request.get('/pwa/' + fixtureStore + '/manifest.webmanifest')
  expect(response.ok()).toBeTruthy()
  const manifest = await response.json()
  expect(manifest.start_url).toContain('/pwa/' + fixtureStore)
  expect(manifest.scope).toContain('/pwa/' + fixtureStore)
  expect(manifest.display).toBe('standalone')
  expect(manifest.name).toBeTruthy()
  expect(manifest.short_name).toBeTruthy()
  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const iconResponse = await request.get(icon.src)
    expect(iconResponse.ok()).toBeTruthy()
  }
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '192x192')).toBeTruthy()
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '512x512')).toBeTruthy()
})

test('首页在当前视口可操作且无横向溢出 @NAV-02', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const size = await page.evaluate(() => ({ width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth }))
  expect(size.scroll).toBeLessThanOrEqual(size.width)
  const nav = page.getByRole('navigation', { name: 'Showcase navigation' })
  await nav.getByRole('button', { name: 'Saved' }).click()
  await expect(nav.getByRole('button', { name: 'Saved' })).toBeVisible()
})

test('隐私政策入口可打开且不展示商户编号 @PRIV-01', async ({ page }) => {
  await page.goto('/privacy/' + fixtureStore)
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible()
  await expect(page.getByText(fixtureStore, { exact: true })).toHaveCount(0)
})

test('拒绝通知权限时页面仍可使用 @PWA-04', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { configurable: true, value: 'denied' })
    Object.defineProperty(window, '__permissionRequests', { value: 0, writable: true })
    Notification.requestPermission = async () => {
      const state = window as unknown as { __permissionRequests: number }
      state.__permissionRequests++
      return 'denied'
    }
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __permissionRequests: number }).__permissionRequests)).toBe(0)
})

test('设置显示通知已阻止且不会自动请求权限 @PWA-04', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { configurable: true, value: 'denied' })
    Object.defineProperty(window, '__permissionRequests', { value: 0, writable: true })
    Notification.requestPermission = async () => {
      const state = window as unknown as { __permissionRequests: number }
      state.__permissionRequests++
      return 'denied'
    }
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText('Blocked', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Allow notifications in browser settings/)).toBeVisible()
  await page.getByRole('button', { name: 'Close app setup' }).click()
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await expect(page.getByText('Blocked', { exact: true }).first()).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __permissionRequests: number }).__permissionRequests)).toBe(0)
})
