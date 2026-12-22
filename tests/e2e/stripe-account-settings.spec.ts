import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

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
  await expect(page.getByRole('button', { name: 'Switch receiving account' })).toHaveCount(0)
  f.data.fixture_stripe_pending[0].ready = true
  await page.getByRole('button', { name: 'Check status' }).click()
  await page.getByRole('button', { name: 'Switch receiving account' }).click()
  await expect(page.getByRole('dialog')).toContainText('Existing payments, refunds and disputes')
  await page.getByRole('button', { name: 'Go back' }).click()
  expect(f.data.fixture_payment_status[0].country).toBe('US')
  await page.getByRole('button', { name: 'Switch receiving account' }).click()
  await page.getByRole('button', { name: 'Confirm switch' }).click()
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
  expect(f.data.fixture_stripe_pending).toHaveLength(0)
})
