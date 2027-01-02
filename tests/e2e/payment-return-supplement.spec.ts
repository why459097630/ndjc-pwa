import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

for (const outcome of ['success', 'cancel'] as const) {
  test((outcome === 'success' ? 'G-APPT-06 G-PAY-02 G-X60 @APPT-06' : 'G-APPT-07 @APPT-07') +
    ' 订金支付返回 ' + outcome, async ({ browser, context, page }) => {
    const fixedTime = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
    await page.clock.setFixedTime(fixedTime)
    const f = await installBusinessFixture(context)
    f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24 }]
    f.data.fixture_deposit_services = [{ dish_id: 'dish-hair', amount_minor: 1500 }]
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
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm booking request' }).click()
    await expect(page.getByText('PayPal checkout')).toBeVisible()
    const id = String(f.data.appointment_requests[0].id)
    expect(f.data.fixture_deposits[0]).toMatchObject({ booking_id: id, state: 'awaiting', amount_minor: 1500 })
    if (outcome === 'success') {
      f.data.fixture_deposits[0].state = 'paid'
    }
    await page.goto('/pwa/' + fixtureStore + '?ndjc_checkout=' + outcome + '&booking_id=' + id)
    await expect.poll(() => f.requests.some(r => r.path === '/functions/v1/booking_payments' &&
      (r.body as { action?: string })?.action === 'payment_status')).toBe(outcome === 'success')
    await expect.poll(() => f.data.fixture_deposits[0].state).toBe(outcome === 'success' ? 'paid' : 'awaiting')
    expect(f.data.appointment_requests[0].status).toBe('pending')
    await expect.poll(() => new URL(page.url()).searchParams.has('ndjc_checkout')).toBe(false)
    if (outcome === 'cancel') {
      await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).click()
      await expect(page.getByRole('button', { name: 'Continue payment' })).toBeVisible()
      return
    }
    await page.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(page.getByText(outcome === 'success' ? /15.00 USD · Paid/ : /Cancelled/).first()).toBeVisible()
    if (outcome === 'success') {
      await expect(page.getByText('Full refund with at least 24h notice.')).toBeVisible()
      await expect(page.getByText(/Full-refund deadline:/)).toBeVisible()
      const mc = await browser.newContext({ serviceWorkers: 'block' })
      await installBusinessFixture(mc, { sharedData: f.data })
      const merchant = await mc.newPage()
      try {
        await merchant.clock.setFixedTime(fixedTime)
        await merchant.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
        await signIn(merchant)
        await merchant.getByRole('button', { name: /^Appointments/ }).click()
        await merchant.getByRole('tab', { name: 'List', exact: true }).click()
        await merchant.locator('.ndjc-admin-appointments-list-items').getByText('Test Haircut', { exact: true }).first().click()
        await expect(merchant.getByText(/15.00 USD · Paid/)).toBeVisible()
        await expect(merchant.getByText('Full refund with at least 24h notice.')).toBeVisible()
        await expect(merchant.locator('.ndjc-booking-details-page')
          .getByRole('button', { name: 'Pending', exact: true })).toHaveAttribute('aria-pressed', 'true')
      } finally { await mc.close() }
    }
  })
}

test('G-X61 退款失败重试后顾客看到最终结果', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const date = new Date(Date.now() + 48 * 3600000).toISOString().slice(0, 10)
  f.data.appointment_requests.push({ id: 'retry-booking', store_id: fixtureStore, client_id: defaultGuestId,
    source_dish_id: 'dish-hair', service_title: 'Test Haircut', customer_name: 'Retry guest',
    customer_contact: 'guest@example.test', preferred_date: date, preferred_time: '10:00',
    booking_start_local: date + 'T10:00:00', booking_end_local: date + 'T10:30:00',
    booking_time_zone: 'UTC', status: 'cancelled', created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  f.data.fixture_deposits = [{ booking_id: 'retry-booking', state: 'refund_failed', amount_minor: 1000,
    refunded_minor: 0, currency: 'usd', cancel_notice_hours: 24 }]
  const gc = await browser.newContext({ serviceWorkers: 'block' })
  await installBusinessFixture(gc, { guestId: defaultGuestId, sharedData: f.data })
  const guest = await gc.newPage()
  try {
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Appointments/ }).click()
    await page.getByRole('button', { name: /Test Haircut/ }).first().click()
    await expect(page.getByText(/Refund needs attention/)).toBeVisible()
    await page.getByRole('button', { name: 'Retry refund' }).click()
    await expect(page.getByText(/Refund queued/)).toBeVisible()
    expect(f.data.fixture_deposits[0].state).toBe('refund_pending')
    f.data.fixture_deposits[0].state = 'refunded'
    f.data.fixture_deposits[0].refunded_minor = 1000
    await guest.goto('http://127.0.0.1:3100/pwa/' + fixtureStore)
    await guest.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await guest.locator('.ndjc-bookings-list-items').getByText('Test Haircut', { exact: true }).first().click()
    await expect(guest.getByText(/10.00 USD · Refunded/)).toBeVisible()
  } finally { await gc.close() }
})

test('G-X63 本地付款入口丢失后仍可读取服务器续期结果', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByRole('button', { name: 'Resume PayPal' })).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.evaluate(store => localStorage.removeItem('ndjc:cloud-renewal:' + store), fixtureStore)
  f.data.fixture_renewal_view = [{ blockingOrder: { orderId: 'test-order-1', checkoutState: 'processing' } }]
  f.data.fixture_renewal_status = [{ status: 'processing', checkoutState: 'processing' }]
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: 'Processing payment…' })).toBeDisabled()
  f.data.fixture_renewal_view = []
  f.data.fixture_renewal_status = [{ status: 'processed', checkoutState: 'processed' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Cloud renewal completed.')).toBeVisible()
  await expect(page.getByText('Current expiry', { exact: true }).locator('..')).toContainText('2099')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cloud status and renewal' })).toContainText('2099')
  expect(f.requests.filter(r => r.path === '/api/merchant-cloud-renewal' &&
    (r.body as { action?: string })?.action === 'checkout')).toHaveLength(1)
})
