import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const paymentEndpoint = (url: URL) => ['/functions/v1/booking_payments', '/api/booking-payments'].includes(url.pathname)

async function openSettings(page: import('@playwright/test').Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
}

test('更换期间保留当前账户，验证后确认切换', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  f.data.fixture_deposits = [{ booking_id: 'old', stripe_account_id: 'acct_old', amount_minor: 1000, state: 'paid' }]
  await page.route('https://connect.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe test page</p>' }))
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  await page.getByRole('button', { name: 'Replace Stripe account' }).click()
  await page.getByRole('combobox', { name: 'Business country or region' }).click()
  await page.getByRole('option', { name: 'Japan' }).click()
  await page.getByRole('button', { name: 'Create Stripe account' }).click()
  await expect(page.getByRole('dialog')).toContainText('Japan')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByText('Stripe test page')).toBeVisible()
  await page.goBack()
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByText('Country · Japan')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm switch' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Check status' })).toHaveCount(0)
  f.data.fixture_stripe_pending[0].ready = true
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await page.getByRole('button', { name: 'Confirm switch' }).click()
  await expect(page.getByRole('dialog')).toContainText('Existing payments, refunds and disputes')
  await page.getByRole('button', { name: 'Go back' }).click()
  expect(f.data.fixture_payment_status[0].country).toBe('US')
  await page.getByRole('button', { name: 'Confirm switch' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm switch' }).click()
  await expect(page.getByText('Country · Japan')).toBeVisible()
  await expect(page.getByText('Country · United States')).toHaveCount(0)
  expect(f.data.fixture_deposits[0]).toMatchObject({ stripe_account_id: 'acct_old', state: 'paid' })
})

test('取消更换申请不改变当前账户', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_stripe_pending = [{ id: 'request-new', country: 'JP', state: 'pending', ready: false, mode: 'test' }]
  await openSettings(page)
  await page.getByRole('button', { name: 'Cancel account request' }).click()
  await page.getByRole('button', { name: 'Cancel request', exact: true }).click()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByText('Account in progress')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
  expect(f.data.fixture_stripe_pending).toHaveLength(0)
})

test('重新进入先显示缓存，刷新完成前禁止操作并更新状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  f.data.fixture_payment_status = [{ connected: true, country: 'JP', mode: 'test',
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  await page.route(paymentEndpoint, async route => {
    if (route.request().postDataJSON()?.action === 'payment_accounts_status') await hold
    await route.fallback()
  })
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeDisabled()
  release()
  await expect(page.getByText('Country · Japan')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
})

test('刷新失败保留缓存并允许重试，恢复前禁止账户操作', async ({ context, page }) => {
  await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.route(paymentEndpoint, async route => {
    if (route.request().postDataJSON()?.action === 'payment_accounts_status') await route.fulfill({ status: 503, body: '{}' })
    else await route.fallback()
  })
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to refresh' })).toBeVisible()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeDisabled()
  await page.unroute(paymentEndpoint)
  await page.getByRole('button', { name: 'Reload settings' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to refresh' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
})

test('从浏览器恢复页面时重新核实 Stripe 状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  f.data.fixture_payment_status = [{ connected: true, country: 'JP', mode: 'test',
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(page.getByText('Country · Japan')).toBeVisible()
})

test('付款设置主次按钮统一外形并区分渐变与白色', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await openSettings(page)
  const incomplete = page.getByText('Setup incomplete', { exact: true })
  const country = page.getByText('Country · United States', { exact: true })
  const countryBox = await country.boundingBox()
  const badgeBox = await incomplete.boundingBox()
  expect(countryBox && badgeBox && badgeBox.y + badgeBox.height <= countryBox.y).toBeTruthy()
  expect(countryBox && badgeBox && Math.abs(countryBox.x - badgeBox.x) < 2).toBeTruthy()
  await expect(incomplete).toHaveCSS('background-color', 'rgba(233, 107, 114, 0.08)')
  await expect(incomplete).toHaveCSS('color', 'rgb(233, 107, 114)')
  await expect(page.getByText('Complete your Stripe account verification.')).toBeVisible()
  await expect(page.getByText('Create a new account with a different country.')).toBeVisible()
  const primary = page.getByRole('button', { name: 'Continue setup' })
  const secondary = page.getByRole('button', { name: 'Change country' })
  await expect(primary).toHaveCSS('background-image', /linear-gradient/)
  await expect(primary).toHaveCSS('box-shadow', /rgba\(236, 72, 153, 0\.26\)/)
  await expect(primary).toHaveCSS('color', 'rgb(255, 255, 255)')
  for (const button of [primary, secondary]) {
    await expect(button).toHaveCSS('height', '32px')
    await expect(button).toHaveCSS('border-radius', '14px')
    await expect(button).toHaveCSS('border-top-width', '0px')
  }
  await expect(secondary).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(secondary).toHaveCSS('box-shadow', 'none')
  await expect(secondary).toHaveCSS('color', 'rgb(43, 48, 51)')
  await secondary.click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(primary).toBeVisible()
})

test('两个未完成账户仅显示最新申请，可再次选择国家', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  f.data.fixture_stripe_pending = [{ id: 'request-old', country: 'BE', state: 'pending', ready: false, mode: 'test' }]
  await page.route('https://connect.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe test page</p>' }))
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Current receiving account', exact: true })).toHaveCount(0)
  await expect(page.locator('.ndjc-section-divider')).toHaveCount(0)
  await expect(page.getByText('Country · Belgium')).toBeVisible()
  await expect(page.getByText('Country · United States')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Manage Stripe account' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Change country' }).click()
  await page.getByRole('combobox', { name: 'Business country or region' }).click()
  await page.getByRole('option', { name: 'Japan' }).click()
  await page.getByRole('button', { name: 'Create Stripe account' }).click()
  await expect(page.getByRole('dialog')).toContainText('previous unfinished request will be replaced')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByText('Stripe test page')).toBeVisible()
  expect(f.data.fixture_stripe_pending[0].country).toBe('JP')
  expect(f.data.fixture_stripe_pending[0].id).not.toBe('request-old')
  expect(f.data.fixture_payment_status[0].country).toBe('US')
})

test('已配置账户继续显示，重复替换只保留最新待配置申请', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  f.data.fixture_stripe_pending = [{ id: 'request-old', country: 'BE', state: 'pending', ready: false, mode: 'test' }]
  await page.route('https://connect.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe test page</p>' }))
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Current receiving account', exact: true })).toBeVisible()
  await expect(page.locator('.ndjc-section-divider')).toHaveCount(1)
  const configured = page.getByText('Ready to receive payments', { exact: true })
  await expect(configured).toHaveCSS('background-color', 'rgba(21, 128, 61, 0.12)')
  await expect(configured).toHaveCSS('color', 'rgb(21, 128, 61)')
  const countryBox = await page.getByText('Country · United States', { exact: true }).boundingBox()
  const badgeBox = await configured.boundingBox()
  expect(countryBox && badgeBox && badgeBox.y + badgeBox.height <= countryBox.y).toBeTruthy()
  expect(countryBox && badgeBox && Math.abs(countryBox.x - badgeBox.x) < 2).toBeTruthy()
  await expect(page.getByText('New booking deposits are sent to this account.')).toBeVisible()
  await expect(page.getByText('Your current account stays active until you confirm the switch.')).toBeVisible()
  await expect(page.getByText('View payments, payouts and account details.')).toBeVisible()
  await expect(page.getByText('An account replacement is already in progress.')).toBeVisible()
  await expect(page.getByText('Country · Belgium')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Manage Stripe account' })).toBeEnabled()
  await page.getByRole('button', { name: 'Change country' }).click()
  await page.getByRole('combobox', { name: 'Business country or region' }).click()
  await page.getByRole('option', { name: 'Japan' }).click()
  await page.getByRole('button', { name: 'Create Stripe account' }).click()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByText('Stripe test page')).toBeVisible()
  await page.goBack()
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByText('Country · Japan')).toBeVisible()
  await expect(page.getByText('Country · Belgium')).toHaveCount(0)
  expect(f.data.fixture_payment_status[0].country).toBe('US')
})

test('旧账户未完成时新账户确认后才成为配置账户', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  f.data.fixture_stripe_pending = [{ id: 'request-new', country: 'JP', state: 'pending', ready: true, mode: 'test' }]
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Current receiving account', exact: true })).toHaveCount(0)
  await expect(page.getByText('Country · United States')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirm account' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm account' }).click()
  await expect(page.getByRole('heading', { name: 'Current receiving account', exact: true })).toBeVisible()
  await expect(page.getByText('Country · Japan')).toBeVisible()
  expect(f.data.fixture_payment_status[0].country).toBe('JP')
  expect(f.data.fixture_stripe_pending).toHaveLength(0)
})


test('后台刷新不锁按钮，旧响应不能覆盖已确认的切换', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: true, country: 'US', mode: 'test',
    chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
  f.data.fixture_stripe_pending = [{ id: 'request-new', country: 'JP', state: 'pending', ready: true, mode: 'test' }]
  await openSettings(page)
  await expect(page.getByRole('button', { name: 'Confirm switch' })).toBeEnabled()

  let release!: () => void
  let started!: () => void
  let delivered!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  const requestStarted = new Promise<void>(resolve => { started = resolve })
  const responseDelivered = new Promise<void>(resolve => { delivered = resolve })
  let intercepted = false
  await page.route(fixtureOrigin + '/functions/v1/booking_payments', async route => {
    if (!intercepted && route.request().postDataJSON()?.action === 'payment_accounts_status') {
      intercepted = true
      started()
      await hold
      try {
        await route.fulfill({ json: { configured: true, countries: ['US', 'JP'],
          current: { id: 'acct_current', country: 'US', mode: 'test', ready: true },
          pending: { id: 'request-new', country: 'JP', state: 'pending', ready: true, mode: 'test' } } })
      } finally { delivered() }
    } else await route.fallback()
  })
  try {
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await requestStarted
    await expect(page.getByRole('button', { name: 'Manage Stripe account' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Confirm switch' })).toBeEnabled()
    await page.getByRole('button', { name: 'Confirm switch' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm switch' }).click()
    await expect(page.getByText('Country · Japan')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Account in progress' })).toHaveCount(0)
  } finally { release() }
  await responseDelivered
  await expect(page.getByText('Country · Japan')).toBeVisible()
  await expect(page.getByText('Country · United States')).toHaveCount(0)
})

test('后台核实失败保留内容，重试成功后恢复操作', async ({ context, page }) => {
  await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
  await page.route(fixtureOrigin + '/functions/v1/booking_payments', async route => {
    if (route.request().postDataJSON()?.action === 'payment_accounts_status')
      await route.fulfill({ status: 503, body: '{}' })
    else await route.fallback()
  })
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to refresh' })).toBeVisible()
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeDisabled()
  await page.unroute(fixtureOrigin + '/functions/v1/booking_payments')
  await page.getByRole('button', { name: 'Reload settings' }).click()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
})

for (const replacing of [false, true]) {
  test(`Stripe 审核状态自动更新并确认，已有账户=${replacing}`, async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    f.data.fixture_payment_status = [{ connected: replacing, country: 'US', mode: 'test',
      chargesEnabled: replacing, payoutsEnabled: replacing, detailsSubmitted: replacing }]
    await page.clock.install()
    await page.route('https://connect.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe test page</p>' }))
    await openSettings(page)
    await page.getByRole('button', { name: replacing ? 'Replace Stripe account' : 'Configure account' }).click()
    await page.getByRole('combobox', { name: 'Business country or region' }).click()
    await page.getByRole('option', { name: 'Japan' }).click()
    await page.getByRole('button', { name: 'Create Stripe account' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('Stripe test page')).toBeVisible()
    await page.goBack()
    await signIn(page)
    await page.getByRole('button', { name: 'Payment settings' }).click()
    await expect(page.getByText('Setup incomplete', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue setup' })).toBeEnabled()
    await expect(page.getByRole('heading', { name: 'Current receiving account' })).toHaveCount(replacing ? 1 : 0)

    f.data.fixture_stripe_pending[0].progress = 'verifying'
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await expect(page.getByText('Verification in progress', { exact: true })).toBeVisible()
    await expect(page.getByText('Verification in progress', { exact: true })).toHaveCSS('background-color', 'rgb(223, 229, 227)')
    await expect(page.getByText('Stripe is reviewing your information.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue setup' })).toBeDisabled()

    f.data.fixture_stripe_pending[0].progress = 'needs_information'
    await page.clock.fastForward(15000)
    await expect(page.getByText('Setup incomplete', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue setup' })).toBeEnabled()

    f.data.fixture_stripe_pending[0].progress = 'verifying'
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await expect(page.getByRole('button', { name: 'Continue setup' })).toBeDisabled()
    f.data.fixture_stripe_pending[0].progress = 'ready'
    f.data.fixture_stripe_pending[0].ready = true
    await page.clock.fastForward(15000)
    await expect(page.getByText('Ready to confirm', { exact: true })).toBeVisible()
    await expect(page.getByText('Ready to confirm', { exact: true })).toHaveCSS('background-color', 'rgb(223, 229, 227)')
    await page.getByRole('button', { name: replacing ? 'Confirm switch' : 'Confirm account' }).click()
    await page.getByRole('dialog').getByRole('button', { name: replacing ? 'Confirm switch' : 'Confirm account' }).click()
    await expect(page.getByText('Ready to receive payments', { exact: true })).toBeVisible()
    await expect(page.getByText('Country · Japan')).toBeVisible()
    await expect.poll(() => f.data.fixture_payment_status[0].country).toBe('JP')
    await expect.poll(() => f.data.fixture_stripe_pending.length).toBe(0)
  })
}

test('没有缓存时立即显示账户区域和禁用加载按钮', async ({ context, page }) => {
  await installBusinessFixture(context)
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  await page.route(fixtureOrigin + '/functions/v1/booking_payments', async route => {
    if (route.request().postDataJSON()?.action === 'payment_accounts_status') await hold
    await route.fallback()
  })
  try {
    await openSettings(page)
    await expect(page.getByRole('heading', { name: 'Payment settings' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Account status' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Loading account settings…' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('Country · United States')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
})

test('新浏览器会话使用本地缓存，刷新后更新且禁止未核实操作', async ({ browser, context, page }) => {
  await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  const state = await context.storageState()
  expect(state.origins.some(origin => origin.localStorage.some(item => item.name.startsWith('ndjc:stripe-account-status:')))).toBeTruthy()
  const next = await browser.newContext({ storageState: state, serviceWorkers: 'block' })
  try {
    const fixture = await installBusinessFixture(next)
    fixture.data.fixture_payment_status = [{ connected: true, country: 'JP', mode: 'test',
      chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true }]
    const fresh = await next.newPage()
    let release!: () => void
    const hold = new Promise<void>(resolve => { release = resolve })
    await fresh.route(fixtureOrigin + '/functions/v1/booking_payments', async route => {
      if (route.request().postDataJSON()?.action === 'payment_accounts_status') await hold
      await route.fallback()
    })
    try {
      await fresh.goto('/pwa/' + fixtureStore)
      await signIn(fresh)
      await fresh.getByRole('button', { name: 'Payment settings' }).click()
      await expect(fresh.getByText('Country · United States')).toBeVisible()
      await expect(fresh.getByRole('button', { name: 'Replace Stripe account' })).toBeDisabled()
    } finally { release() }
    await expect(fresh.getByText('Country · Japan')).toBeVisible()
    await expect(fresh.getByRole('button', { name: 'Replace Stripe account' })).toBeEnabled()
  } finally { await next.close() }
})

test('过期账户缓存不显示旧收款资料并重新加载', async ({ context, page }) => {
  await installBusinessFixture(context)
  await openSettings(page)
  await expect(page.getByText('Country · United States')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(name => name.startsWith('ndjc:stripe-account-status:'))
    if (!key) throw new Error('Missing account cache')
    const cached = JSON.parse(localStorage.getItem(key) || '{}')
    cached.at = Date.now() - 24 * 60 * 60 * 1000 - 1
    localStorage.setItem(key, JSON.stringify(cached))
  })
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  await page.route(fixtureOrigin + '/functions/v1/booking_payments', async route => {
    if (route.request().postDataJSON()?.action === 'payment_accounts_status') await hold
    await route.fallback()
  })
  try {
    await page.getByRole('button', { name: 'Payment settings' }).click()
    await expect(page.getByRole('button', { name: 'Loading account settings…' })).toBeDisabled()
    await expect(page.getByText('Country · United States')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('Country · United States')).toBeVisible()
})
