import { chooseSelectValue } from './select-field-helper'
import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('商家配置商品定金并在顾客预约中展示金额', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByText('Require deposits', { exact: true }).click()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByText('Require booking deposit', { exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dishes.find(d => d.id === 'dish-hair')?.booking_deposit_required).toBe(true)
  await expect(page.getByText('Deposit amount needed').first()).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByText('Deposit amount needed')).toBeVisible()
  await page.getByLabel('Test Haircut · USD').fill('15.00')
  await page.getByRole('button', { name: 'Save amount' }).click()
  await expect(page.getByText('Deposit amount saved.')).toBeVisible()
  expect(f.data.fixture_deposit_services).toContainEqual({ dish_id: 'dish-hair', amount_minor: 1500 })
  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(guestContext, { sharedData: f.data })
  const guest = await guestContext.newPage()
  await guest.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await guest.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Stripe checkout</p>' }))
  try {
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByText('Test Haircut', { exact: true }).click()
    await expect(guest.getByText('Booking deposit · 15.00 USD')).toBeVisible()
    await guest.getByRole('button', { name: 'Book appointment' }).click()
    await expect(guest.getByText(/Deposit · 15.00 USD/)).toBeVisible()
    await guest.getByRole('button', { name: /Today/ }).first().click()
    await guest.getByPlaceholder('Enter your name').fill('Deposit guest')
    await guest.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
    await guest.getByRole('button', { name: '10:00', exact: true }).click()
    await guest.getByRole('button', { name: 'Submit request' }).click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
    await expect(guest.getByText('Stripe checkout')).toBeVisible()
    expect(f.data.fixture_deposits[0]).toMatchObject({ amount_minor: 1500, currency: 'usd', state: 'awaiting' })
    f.data.fixture_deposits[0].state = 'paid'
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore + '?ndjc_checkout=success&booking_id=' + f.data.fixture_deposits[0].booking_id)
    await expect.poll(() => new URL(guest.url()).searchParams.has('ndjc_checkout')).toBe(false)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByText(/15.00 USD · Paid/).first()).toBeVisible()
  } finally { await guestContext.close() }
})

test('未连接 Stripe 时不能开启商品定金', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: false, chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByText('Enable deposits in Booking settings and connect a verified Stripe account first.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Require booking deposit' })).toBeDisabled()
  expect(f.data.dishes.find(d => d.id === 'dish-hair')?.booking_deposit_required).toBeFalsy()
})

test('缺少金额时顾客不能提交预约', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.find(d => d.id === 'dish-hair')!.booking_deposit_required = true
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
  f.data.fixture_deposit_services = []
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText(/Booking deposit is being configured/)).toBeVisible()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Booking deposit is being configured/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  expect(f.data.appointment_requests).toHaveLength(0)
})


test('停用定金后仍可清除旧金额以更换币种', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: false, currency: 'usd', cancel_notice_hours: 24, updated_at: '2026-01-01T00:00:00.000Z' }]
  f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Payment settings' }).click()
  await expect(page.getByLabel('Search services')).toBeVisible()
  await page.getByLabel('Search services').fill('Haircut')
  await expect(page.getByText('Deposit off · Saved amount')).toBeVisible()
  await page.getByRole('button', { name: 'Clear amount' }).click()
  await expect(page.getByText('Deposit amount cleared.')).toBeVisible()
  expect(f.data.fixture_deposit_services).toHaveLength(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByRole('button', { name: 'Require deposits' }).click()
  await chooseSelectValue(page.getByLabel('Currency'), 'eur')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  expect(f.data.fixture_deposit_settings[0].currency).toBe('eur')
})
