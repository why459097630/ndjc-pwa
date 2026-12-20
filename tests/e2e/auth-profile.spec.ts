import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, merchantEmail, merchantPassword, otherEmail } from './business-fixture'

async function attemptSignIn(page: Page, email: string, password: string) {
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill(email)
  await page.getByPlaceholder('Enter password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test('有效账号进入所属后台 @AUTH-01 @ADMIN-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  expect(f.requests.some((r) => r.path === '/rest/v1/store_memberships' && r.actor)).toBeTruthy()
  expect(f.unexpected).toEqual([])
})

test('错误密码不能进入后台 @AUTH-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await attemptSignIn(page, merchantEmail, 'wrong-password')
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Items/ })).toHaveCount(0)
  await expect.poll(() => f.requests.filter((r) => r.path === '/auth/v1/token').length).toBeGreaterThan(0)
  expect(f.unexpected).toEqual([])
})

test('其他商户账号不能进入当前后台 @AUTH-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await attemptSignIn(page, otherEmail, merchantPassword)
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Items/ })).toHaveCount(0)
  await expect.poll(() => f.requests.some((r) => r.path === '/auth/v1/logout')).toBeTruthy()
  expect(f.unexpected).toEqual([])
})

test('登录处理中禁止重复提交 @AUTH-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.delayNext('POST', '/auth/v1/token', 1500)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('button', { name: 'Open store admin' }).click()
  await page.getByPlaceholder('Enter email').fill('merchant-a@example.test')
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Signing in...' })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  expect(f.requests.filter((r) => r.path === '/auth/v1/token')).toHaveLength(1)
})

test('退出后不能返回受保护后台 @ADMIN-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: /^Items/ })).toHaveCount(0)
  expect(f.requests.some((r) => r.path === '/auth/v1/logout')).toBeTruthy()
})

test('后台进入子页后返回保留登录 @ADMIN-04', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Items', { exact: true }).first()).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: /^Sign out/ })).toBeVisible()
})

test('后台云端状态入口打开续费页 @ADMIN-03 @CLOUD-01', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText(/renew/i).first()).toBeVisible()
})

test('密码不一致或过短时不能提交 @PASSWORD-02 @PASSWORD-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Password/ }).click()
  await page.getByPlaceholder('Enter current password').fill(merchantPassword)
  await page.getByPlaceholder('Enter new password').fill('abc')
  await page.getByPlaceholder('Confirm new password').fill('abc')
  await expect(page.getByRole('button', { name: 'Update password' })).toBeDisabled()
  await page.getByPlaceholder('Enter new password').fill('valid-password')
  await page.getByPlaceholder('Confirm new password').fill('different-password')
  await expect(page.getByRole('button', { name: 'Update password' })).toBeDisabled()
  expect(f.requests.filter((r) => r.method === 'PUT' && r.path === '/auth/v1/user')).toHaveLength(0)
})

test('取消资料编辑保留原值 @PROFILE-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Unsaved title')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Test Studio')
  expect(f.data.store_profiles[0].title).toBe('Test Studio')
})

test('修改密码后旧密码失效新密码可登录 @PASSWORD-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Password/ }).click()
  await page.getByPlaceholder('Enter current password').fill(merchantPassword)
  await page.getByPlaceholder('Enter new password').fill('new-test-password')
  await page.getByPlaceholder('Confirm new password').fill('new-test-password')
  await page.getByRole('button', { name: 'Update password' }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  expect(f.requests.some((r) => r.method === 'PUT' && r.path === '/auth/v1/user')).toBeTruthy()
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Invalid account or password.')).toBeVisible()
  await page.getByPlaceholder('Enter password').fill('new-test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
})

test('保存资料写入当前商户并公开显示 @PROFILE-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Updated Test Studio')
  await page.getByPlaceholder('Enter store address').fill('25 Updated Street')
  await page.getByPlaceholder(/Mon - Fri: 10:00 AM/).fill('Tuesday 10–6')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.store_profiles.find((r) => r.store_id === fixtureStore)?.title).toBe('Updated Test Studio')
  expect(f.data.store_profiles.find((r) => r.store_id !== fixtureStore)?.title).toBe('Other Studio')
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await expect(page.getByText('Updated Test Studio', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('25 Updated Street', { exact: true })).toBeVisible()
  await expect(page.getByText('Tuesday 10–6', { exact: true })).toBeVisible()
})

test('资料保存失败保留输入 @PROFILE-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Enter store title').fill('Retry title')
  f.failNext('PATCH', '/rest/v1/store_profiles')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.requests.some((r) => r.method === 'PATCH' && r.path === '/rest/v1/store_profiles')).toBeTruthy()
  await expect(page.getByText(/Cloud save failed/).first()).toBeVisible()
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Retry title')
  expect(f.data.store_profiles.find((r) => r.store_id === fixtureStore)?.title).toBe('Test Studio')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.store_profiles.find((r) => r.store_id === fixtureStore)?.title).toBe('Retry title')
})

test('退出后切换商户仅显示新商户数据 @AUTH-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect(page.getByPlaceholder('Enter password')).toBeVisible()
  await page.goto('/pwa/store_test_000002')
  await expect(page.getByText('Other Service', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Haircut', { exact: true })).toHaveCount(0)
  await attemptSignIn(page, otherEmail, merchantPassword)
  await expect(page.getByRole('button', { name: /^Items/ })).toBeVisible()
  expect(f.requests.some((r) => r.path === '/rest/v1/store_memberships' && r.actor === '00000000-0000-4000-8000-000000000012')).toBeTruthy()
})

test('无效地图地址阻止资料保存 @PROFILE-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await page.getByPlaceholder('Paste map URL').fill('not-a-url')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Enter a valid http or https map URL.')).toBeVisible()
  expect(f.requests.filter((r) => r.method === 'PATCH' && r.path === '/rest/v1/store_profiles')).toHaveLength(0)
})

test('顾客地图入口打开当前商户地址 @PROFILEVIEW-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.store_profiles[0].map_url = 'https://maps.example.test/studio'
  await page.addInitScript(() => {
    window.open = (url) => {
      ;(window as unknown as { openedMap: string }).openedMap = String(url)
      return null
    }
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await page.getByRole('button', { name: /Address.*10 Test Street/ }).click()
  expect(await page.evaluate(() => (window as unknown as { openedMap: string }).openedMap)).toBe('https://maps.example.test/studio')
})

test('缺少可选商家资料时仍显示详情页 @PROFILEVIEW-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.store_profiles[0], { address: '', hours: '', subtitle: '', map_url: '' })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await expect(page.getByText('Test Studio', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Address.*10 Test Street/ })).toHaveCount(0)
})

test('退出商家后即使云端解绑失败也撤销本机通知授权 @PWA-05', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const readAccess = () => page.evaluate(async store => {
    const request = indexedDB.open('ndjc-merchant-push-access', 1)
    return new Promise<unknown>((resolve, reject) => {
      request.onupgradeneeded = () => request.transaction?.abort()
      request.onerror = () => resolve(undefined)
      request.onsuccess = () => {
        const db = request.result
        const read = db.transaction('stores').objectStore('stores').get(store)
        read.onsuccess = () => { resolve(read.result); db.close() }
        read.onerror = () => reject(read.error)
      }
    })
  }, fixtureStore)
  await expect.poll(readAccess).toBe(true)
  f.failAlways('POST', '/functions/v1/send_push')
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect.poll(readAccess).toBe(false)
  await expect.poll(() => f.requests.some(r => r.path === '/functions/v1/send_push' &&
    (r.body as { action?: string })?.action === 'unregister_push_device')).toBe(true)
  await page.getByPlaceholder('Enter email').fill('merchant-a@example.test')
  await page.getByPlaceholder('Enter password').fill(merchantPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect.poll(readAccess).toBe(true)
})
