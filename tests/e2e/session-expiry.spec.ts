import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, merchantEmail, merchantPassword } from './business-fixture'

async function signInRemembered(page: Page) {
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill(merchantEmail)
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByText('Remember this device').click()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
}

async function expireStoredSession(page: Page) {
  await page.evaluate(() => {
    const key = 'ndjc_showcase_supabase_auth'
    const raw = localStorage.getItem(key)
    if (!raw) throw new Error('Expected a stored merchant session')
    const session = JSON.parse(raw)
    session.expires_at = Math.floor(Date.now() / 1000) - 120
    session.refresh_token = 'revoked-test-refresh-token'
    localStorage.setItem(key, JSON.stringify(session))
  })
}

test('会话过期后重新打开后台需要登录 @AUTH-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signInRemembered(page)
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  await expireStoredSession(page)
  await page.reload()
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Items/ })).toHaveCount(0)
  await expect.poll(() => f.requests.filter(r => r.path === '/auth/v1/token').length).toBeGreaterThan(1)
})

test('密码页会话失效后不能继续使用后台 @PASSWORD-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signInRemembered(page)
  await page.getByRole('button', { name: /^Password/ }).click()
  await expect(page.getByPlaceholder('Enter current password')).toBeVisible()
  await expireStoredSession(page)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await expect(page.getByPlaceholder('Enter current password')).toHaveCount(0)
  expect(f.requests.filter(r => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
})
