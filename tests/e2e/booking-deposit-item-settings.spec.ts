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
  await chooseSelectValue(page.getByLabel('Default deposit method'), 'percent')
  await page.getByLabel('Default percentage').fill('20')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await page.getByText('Require booking deposit', { exact: true }).click()
  await expect(page.getByText('Booking deposit · 5.00 USD')).toBeVisible()
  await chooseSelectValue(page.getByLabel('Deposit method'), 'fixed')
  await page.getByLabel('Deposit amount · USD').fill('15.00')
  await expect(page.getByText('Booking deposit · 15.00 USD')).toBeVisible()
  if (!(await page.getByLabel('Category *').inputValue()).trim()) {
    await page.getByRole('button', { name: 'Hair', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dishes.find(d => d.id === 'dish-hair')?.booking_deposit_required).toBe(true)
  expect(f.data.dishes.find(d => d.id === 'dish-hair')).toMatchObject({
    booking_deposit_mode: 'fixed', booking_deposit_value: 1500
  })
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeHidden()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByLabel('Deposit amount · USD')).toHaveValue('15.00')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const guestContext = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(guestContext, { sharedData: f.data })
  const guest = await guestContext.newPage()
  await guest.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await guest.route('https://www.sandbox.paypal.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>PayPal checkout</p>' }))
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
    const confirm = guest.getByRole('dialog')
    await expect(confirm.getByText('Deposit due now', { exact: true })).toBeVisible()
    await expect(confirm.getByText('15.00 USD', { exact: true })).toBeVisible()
    await expect(confirm.getByText(/Full refund if canceled at least \d+ hours? before the appointment\./)).toBeVisible()
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
    await expect(guest.getByText('PayPal checkout')).toBeVisible()
    expect(f.data.fixture_deposits[0]).toMatchObject({ amount_minor: 1500, currency: 'usd', state: 'awaiting' })
    f.data.fixture_deposits[0].state = 'paid'
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore + '?ndjc_checkout=success&booking_id=' + f.data.fixture_deposits[0].booking_id)
    await expect.poll(() => new URL(guest.url()).searchParams.has('ndjc_checkout')).toBe(false)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByText(/15.00 USD · Paid/).first()).toBeVisible()
  } finally { await guestContext.close() }
})

test('未连接 PayPal 时不能开启商品定金', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_payment_status = [{ connected: false, chargesEnabled: false, payoutsEnabled: false, detailsSubmitted: false }]
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByText('Enable booking and deposits and connect a verified PayPal account first.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Require booking deposit' })).toBeDisabled()
  expect(f.data.dishes.find(d => d.id === 'dish-hair')?.booking_deposit_required).toBeFalsy()
})

test('缺少金额时顾客不能提交预约', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.dishes.find(d => d.id === 'dish-hair')!.booking_deposit_required = true
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24, default_mode: 'fixed', default_value: 5000 }]
  f.data.fixture_deposit_services = []
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText(/Booking deposit is currently unavailable. Please contact the business/)).toBeVisible()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Booking deposit is currently unavailable. Please contact the business/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  expect(f.data.appointment_requests).toHaveLength(0)
})


test('服务百分比覆盖与默认值变更相互隔离', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'percent', default_value: 20, updated_at: '2026-01-01T00:00:00.000Z' }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'percent'
  dish.booking_deposit_value = 50
  dish.discount_price = 20
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  await page.getByLabel('Default percentage').fill('10')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Test Haircut/ }).first().click()
  await expect(page.getByLabel('Deposit percentage')).toHaveValue('50')
  await expect(page.getByText('Booking deposit · 10.00 USD')).toBeVisible()
  await chooseSelectValue(page.getByLabel('Deposit method'), 'default')
  await expect(page.getByText('Booking deposit · 2.00 USD')).toBeVisible()
})
