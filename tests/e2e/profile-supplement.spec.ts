import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, merchantPassword, merchantEmail } from './business-fixture'

const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
const publicStore = async (page: import('@playwright/test').Page) => {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
}

test('G-ADMIN-03 当前商户云端状态与续费入口', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores.find(r => r.store_id === fixtureStore)!, {
    service_status: 'active', is_write_allowed: true, service_end_at: '2099-12-31T12:00:00Z'
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const status = page.getByRole('button', { name: 'Cloud status and renewal' })
  await expect(status).toContainText('Cloud Active')
  await expect(status).toContainText(/days left/i)
  await status.click()
  await expect(page.getByText(/renew/i).first()).toBeVisible()
  expect(f.requests.some(r => r.path === '/rest/v1/stores')).toBeTruthy()
})

test('G-X15 G-X16 资料图片上传移除保存后公开回读', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  const inputs = page.locator('input[type=file]')
  await inputs.nth(0).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: image })
  await inputs.nth(1).setInputFiles([
    { name: 'cover1.png', mimeType: 'image/png', buffer: image },
    { name: 'cover2.png', mimeType: 'image/png', buffer: image }
  ])
  await expect(page.getByRole('button', { name: 'Remove image' })).toHaveCount(3)
  await page.getByRole('button', { name: 'Remove image' }).first().click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => Boolean(f.data.store_profiles.find(r => r.store_id === fixtureStore)?.logo_url)).toBeTruthy()
  const profile = f.data.store_profiles.find(r => r.store_id === fixtureStore)!
  expect(profile.cover_url).toBeTruthy()
  await page.goto('/pwa/' + fixtureStore)
  await publicStore(page)
  await expect(page.getByRole('button', { name: 'Cover 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cover 2' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Preview store logo' })).toBeVisible()
})

test('G-X17 G-X67 联系方式与地图保存后公开入口', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = url => { (window as unknown as { opened: string }).opened = String(url); return null }
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store address').fill('25 Updated Street')
  await page.getByPlaceholder('Paste map URL').fill('https://maps.example.test/updated')
  await page.getByPlaceholder('Contact name').fill('Website')
  await page.getByPlaceholder('Phone, email, or link').fill('https://studio.example.test')
  await page.getByRole('button', { name: 'Add', exact: true, disabled: false }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.store_profiles.find(r => r.store_id === fixtureStore)?.map_url).toBe('https://maps.example.test/updated')
  await page.goto('/pwa/' + fixtureStore)
  await publicStore(page)
  await expect(page.getByRole('button', { name: 'Copy Website' })).toContainText('https://studio.example.test')
  await page.getByRole('button', { name: /Address.*25 Updated Street/ }).click()
  expect(await page.evaluate(() => (window as unknown as { opened: string }).opened)).toBe('https://maps.example.test/updated')
})

test('G-X18 资料服务列表更新不改变商品预约数据', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const original = structuredClone(f.data.dishes)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter service name').fill('Consultation')
  await page.getByRole('button', { name: 'Add', exact: true, disabled: false }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => String(f.data.store_profiles.find(r => r.store_id === fixtureStore)?.services_json)).toContain('Consultation')
  expect(f.data.dishes).toEqual(original)
  await page.goto('/pwa/' + fixtureStore)
  await publicStore(page)
  await expect(page.getByText('Consultation', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByText('Consultation', { exact: true })).toHaveCount(0)
})

test('G-X19 资料离开时继续与放弃均不写云端', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Draft only')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Stay', exact: true }).click()
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Draft only')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(f.data.store_profiles.find(r => r.store_id === fixtureStore)?.title).toBe('Test Studio')
  expect(f.requests.filter(r => r.method !== 'GET' && r.path === '/rest/v1/store_profiles')).toHaveLength(0)
})

test('G-X65 商家修改凭据后重新登录保持商户绑定', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Password/ }).click()
  await page.getByPlaceholder('Enter current password').fill(merchantPassword)
  await page.getByPlaceholder('Enter new password').fill('new-test-password')
  await page.getByPlaceholder('Confirm new password').fill('new-test-password')
  await page.getByRole('button', { name: 'Update password' }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await page.getByPlaceholder('Enter email').fill(merchantEmail)
  await page.getByPlaceholder('Enter password').fill('new-test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  expect(f.requests.filter(r => r.path === '/rest/v1/store_memberships' && r.actor).length).toBeGreaterThan(1)
})

test('G-X66 商家记住登录恢复与退出清理', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill(merchantEmail)
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByText('Remember this device').click()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect(page.getByRole('button', { name: /^Sign out/ })).toBeVisible()
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
})

test('商家展示页显示低调的 Builder 入口', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = url => { (window as unknown as { opened: string }).opened = String(url); return null }
  })
  await page.goto('/pwa/' + fixtureStore)
  await publicStore(page)
  const entry = page.getByRole('button', { name: 'Create your hub on Think It Done' })
  await expect(entry).toBeVisible()
  await expect(entry).toHaveCSS('font-size', '12px')
  await expect(entry.getByText('Think It Done', { exact: true })).toHaveCSS('color', 'rgb(100, 116, 139)')
  await expect(entry.getByText('Create your hub →', { exact: true })).toHaveCSS('color', 'rgb(89, 107, 219)')
  await entry.click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened?: string }).opened)).toBe('https://www.thinkitdoneapp.com/builder')
})
