import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, merchantPassword, signIn } from './business-fixture'

const nextPassword = 'new-test-password'
const currentField = (page: Page) => page.getByPlaceholder('Enter current password')
const nextField = (page: Page) => page.getByPlaceholder('Enter new password')
const confirmField = (page: Page) => page.getByPlaceholder('Confirm new password')
const submit = (page: Page) => page.getByRole('button', { name: 'Update password' })

async function openPassword(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Password/ }).click()
  await expect(currentField(page)).toBeVisible()
}

async function fillPassword(page: Page, current = merchantPassword, next = nextPassword) {
  await currentField(page).fill(current)
  await nextField(page).fill(next)
  await confirmField(page).fill(next)
}

test('旧密码错误保留会话且不更新 @PASSWORD-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page, 'wrong-password')
  await submit(page).click()
  await expect(page.getByText('Current password is incorrect.')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('ndjc_showcase_supabase_auth'))).toBeTruthy()
  await fillPassword(page)
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
})

test('验证服务异常不提示旧密码错误且可重试 @PASSWORD-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.failNext('POST', '/auth/v1/token')
  await submit(page).click()
  await expect(page.getByText('Unable to verify your password. Please try again.')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
})

test('长度边界、确认不一致和纯空格阻止提交 @PASSWORD-02 @PASSWORD-03 @PASSWORD-07', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await currentField(page).fill(merchantPassword)
  await nextField(page).fill('1234567')
  await confirmField(page).fill('1234567')
  await expect(page.getByText('New password must be at least 8 characters.')).toBeVisible()
  await expect(submit(page)).toBeDisabled()
  await nextField(page).fill('        ')
  await expect(page.getByText('Password cannot contain only spaces.')).toBeVisible()
  await expect(submit(page)).toBeDisabled()
  await nextField(page).fill('12345678')
  await confirmField(page).fill('12345679')
  await expect(page.getByText('Passwords do not match.')).toBeVisible()
  await expect(submit(page)).toBeDisabled()
  await confirmField(page).fill('12345678')
  await expect(submit(page)).toBeEnabled()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
})

test('含首尾空格的新密码原样保存和登录 @PASSWORD-08', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const spaced = '  new-test-password  '
  await openPassword(page)
  await fillPassword(page, merchantPassword, spaced)
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  const put = f.requests.find(r => r.method === 'PUT' && r.path === '/auth/v1/user')
  expect(put?.body).toEqual({ password: spaced, current_password: merchantPassword })
  await page.getByPlaceholder('Enter password').fill(spaced.trim())
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Invalid account or password.')).toBeVisible()
  await page.getByPlaceholder('Enter password').fill(spaced)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
})

test('新旧密码相同不能提交 @PASSWORD-09', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page, merchantPassword, merchantPassword)
  await expect(page.getByText('New password must differ from the current password.')).toBeVisible()
  await expect(submit(page)).toBeDisabled()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
})

test('保存中阻止返回、Home 和重复提交 @PASSWORD-10', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  const release = f.holdNext('PUT', '/auth/v1/user')
  await submit(page).click()
  try {
    await expect.poll(() => f.requests.some(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toBeTruthy()
    await expect(currentField(page)).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Updating...' })).toBeDisabled()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(currentField(page)).toBeVisible()
    await page.getByRole('button', { name: 'Home', exact: true }).click()
    await expect(currentField(page)).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(1)
})

test('更新被拒绝保留输入并允许重试 @PASSWORD-11', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.respondNext('PUT', '/auth/v1/user', 422, { message: 'Password rejected' })
  await submit(page).click()
  await expect(page.getByText('Password update failed.')).toBeVisible()
  await expect(nextField(page)).toHaveValue(nextPassword)
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
})

test('令牌失效且刷新失败后要求重新登录 @PASSWORD-04 @PASSWORD-12', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.respondNext('PUT', '/auth/v1/user', 401, { message: 'JWT expired' })
  f.respondNext('POST', '/auth/v1/token?refresh_token', 400, { message: 'Invalid refresh token' })
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(1)
})

test('验证身份不一致不更新任何账户 @PASSWORD-13', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.substituteNextPasswordIdentity()
  await submit(page).click()
  await expect(page.getByText('Account identity changed. Please sign in again.')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('ndjc_showcase_supabase_auth'))).toBeTruthy()
})

test('退出请求失败时仍清理本机登录并可使用新密码登录 @PASSWORD-14', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.failLogoutAfterPasswordUpdate()
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ndjc_showcase_supabase_auth'))).toBeNull()
  await page.getByPlaceholder('Enter password').fill(nextPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
})

test('返回后重新进入清空密码草稿 @PASSWORD-15', async ({ context, page }) => {
  await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Password/ }).click()
  await expect(currentField(page)).toHaveValue('')
  await expect(nextField(page)).toHaveValue('')
  await expect(confirmField(page)).toHaveValue('')
})

test('离线时不发送密码更新请求 @PASSWORD-16', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  await context.setOffline(true)
  await submit(page).click()
  await expect(page.getByText('You are offline. Please reconnect and try again.')).toBeVisible()
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
  await context.setOffline(false)
})

test('改密码后重新登录使用所属商户 @PASSWORD-17', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  await submit(page).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Invalid account or password.')).toBeVisible()
  await page.getByPlaceholder('Enter password').fill(nextPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
  expect(f.requests.some(r => r.path === '/rest/v1/store_memberships' && r.query.includes(fixtureStore))).toBeTruthy()
  expect(await page.evaluate(() => localStorage.getItem('ndjc_showcase_supabase_auth'))).toBeTruthy()
})

test('更新响应丢失时提示重新登录并确认密码状态 @PASSWORD-18', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPassword(page)
  await fillPassword(page)
  f.failPasswordResponseAfterWrite()
  await submit(page).click()
  await expect(page.getByText('Unable to confirm password update. Please sign in again.')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ndjc_showcase_supabase_auth'))).toBeNull()
  await page.getByPlaceholder('Enter password').fill(nextPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible()
})
