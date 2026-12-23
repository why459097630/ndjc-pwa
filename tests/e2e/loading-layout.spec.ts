import { test, expect, type Locator } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function expectCentered(status: Locator, container: Locator) {
  await expect(status.locator('.ndjc-spinner')).toBeVisible()
  const a = (await status.boundingBox())!
  const b = (await container.boundingBox())!
  expect(Math.abs((a.x + a.width / 2) - (b.x + b.width / 2))).toBeLessThan(30)
}

test('商品列表首次加载居中，已完成的空列表刷新不重复显示加载', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.splice(0)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  let release = f.holdNext('POST', '/rest/v1/rpc/ndjc_admin_catalog_page')
  try {
    await page.getByRole('button', { name: /^Items/ }).click()
    const status = page.getByRole('status').filter({ hasText: 'Loading items…' })
    await expectCentered(status, page.locator('.ndjc-apk-admin-items-list-layer'))
    await expect(page.getByText('No items yet', { exact: true })).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  release = f.holdNext('POST', '/rest/v1/rpc/ndjc_admin_catalog_page')
  try {
    const before = f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_admin_catalog_page').length
    await page.getByRole('button', { name: /^Items/ }).click()
    await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_admin_catalog_page').length).toBeGreaterThan(before)
    await expect(page.getByText('No items yet', { exact: true })).toBeVisible()
    await expect(page.getByText('Loading items…', { exact: true })).toHaveCount(0)
  } finally { release() }
})

test('预约列表首次加载在列表区域居中', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/rest/v1/rpc/ndjc_merchant_appointment_list_page', async route => {
    await gate
    await route.fallback()
  })
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    const status = page.getByRole('status').filter({ hasText: 'Loading appointments…' })
    await expectCentered(status, page.locator('.ndjc-admin-appointments-list-layer'))
    await expect(page.getByText('No appointment requests yet')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('No appointment requests yet')).toBeVisible()
})

test('公告首次加载显示列表提示，完成后显示空状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.announcements.splice(0)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const releases = Array.from({ length: 3 }, () =>
    f.holdQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published'))
  try {
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Loading announcements…' }).locator('.ndjc-spinner')).toBeVisible()
    await expect(page.getByText('No updates yet')).toHaveCount(0)
  } finally { releases.forEach(release => release()) }
  await expect(page.getByText('No updates yet')).toBeVisible()
})
