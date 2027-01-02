import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

const paymentDisclosure = 'Your deposit is paid directly to the business. For booking, payment or refund questions, please contact the business.'
const historyDisclosure = 'The business collected your deposit. For payment or refund questions, please contact the business.'

test('押金说明仅在需要付款的预约提交页和确认弹窗显示', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  const open = async () => {
    await page.goto('/pwa/' + fixtureStore)
    await page.getByText('Test Haircut', { exact: true }).click()
    await page.getByRole('button', { name: 'Book appointment' }).click()
  }
  await open()
  await expect(page.getByText(paymentDisclosure, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Deposit guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByText(paymentDisclosure, { exact: true })).toBeVisible()
  await expect(confirm.getByText(/Full refund if canceled at least 24 hours/)).toBeVisible()
  f.data.fixture_deposit_settings[0].enabled = false
  await open()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeVisible()
  await expect(page.getByText(paymentDisclosure, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('No deposit guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(confirm).toBeVisible()
  await expect(confirm.getByText(paymentDisclosure, { exact: true })).toHaveCount(0)
})

test('关闭押金后历史付款和退款详情仍显示说明', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: false, currency: 'usd', cancel_notice_hours: 48,
    default_mode: 'fixed', default_value: 1500 }]
  const date = new Date(Date.now() + 72 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'history-deposit', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Deposit guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_duration_minutes: 30, booking_time_zone: 'UTC', status: 'confirmed',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'history-deposit', state: 'paid', amount_minor: 1000,
    refunded_minor: 0, currency: 'usd', cancel_notice_hours: 24 }]
  const open = async () => {
    await page.goto('/pwa/' + fixtureStore)
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(page.getByRole('heading', { name: 'Booking details' })).toBeVisible()
  }
  await open()
  await expect(page.getByText(/10.00 USD · Paid/)).toBeVisible()
  await expect(page.getByText(historyDisclosure, { exact: true })).toBeVisible()
  Object.assign(f.data.fixture_deposits[0], { state: 'refunded', refunded_minor: 1000, submitted_at: new Date().toISOString() })
  await open()
  await expect(page.getByText(/10.00 USD · Refunded/)).toBeVisible()
  await expect(page.getByText(historyDisclosure, { exact: true })).toBeVisible()
  f.data.fixture_deposits = []
  await open()
  await expect(page.getByText(/10.00 USD · Refunded/)).toHaveCount(0)
  await expect(page.getByText(historyDisclosure, { exact: true })).toHaveCount(0)
})

test('商品详情和预约页复用同一份定金报价', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  await page.goto('/pwa/' + fixtureStore)
  const detailQuote = page.waitForResponse(r => (r.url().includes('/functions/v1/booking_payments') || r.url().includes('/api/booking-payments')) && r.request().postDataJSON()?.action === 'quote')
  await page.getByText('Test Haircut', { exact: true }).click()
  await detailQuote
  await expect(page.getByText('Booking deposit · 10.00 USD')).toBeVisible()
  const releaseQuote = f.holdNext('POST', '/functions/v1/booking_payments')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
  await expect.poll(() => f.requests.filter(r => r.path === '/functions/v1/booking_payments' && (r.body as { action?: string })?.action === 'quote').length).toBeGreaterThanOrEqual(2)
  f.data.fixture_deposit_settings[0].default_value = 1500
  releaseQuote()
  await expect(page.getByText(/Deposit · 15.00 USD · Payment required/)).toBeVisible()
})

test('确认期间退款规则变化时重新确认后才跳转付款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.route('https://www.sandbox.paypal.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>PayPal checkout</p>' }))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Deposit guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByText(/Full refund if canceled at least 24 hours/)).toBeVisible()
  f.data.fixture_deposit_settings[0].cancel_notice_hours = 48
  await confirm.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText(/deposit or refund policy changed/i)).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(0)
  await expect(page.getByText(/Full refund if canceled at least 48 hours/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(confirm.getByText(/Full refund if canceled at least 48 hours/)).toBeVisible()
  await confirm.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText('PayPal checkout')).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(1)
  expect(f.data.fixture_deposits[0]).toMatchObject({ cancel_notice_hours: 48, amount_minor: 1000 })
})
