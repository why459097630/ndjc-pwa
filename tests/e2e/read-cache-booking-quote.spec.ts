import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('booking quote is shown during refresh and rechecked before confirmation', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = f.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  dish.booking_deposit_mode = 'default'
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  const detailQuote = page.waitForResponse(r => r.url().includes('/functions/v1/booking_payments') && r.request().postDataJSON()?.action === 'quote')
  await page.getByText('Test Haircut', { exact: true }).click()
  await detailQuote
  await expect(page.getByText('Booking deposit · 10.00 USD')).toBeVisible()
  const release = f.holdNext('POST', '/functions/v1/booking_payments')
  try {
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
    await page.getByRole('button', { name: /Today/ }).first().click()
    await page.getByPlaceholder('Enter your name').fill('Quote guest')
    await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
    await page.getByRole('button', { name: '10:00', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  } finally { release() }
  await page.getByRole('button', { name: 'Submit request' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm).toBeVisible()
  f.data.fixture_deposit_settings[0].default_value = 1500
  await confirm.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText(/deposit or refund policy changed/i)).toBeVisible()
  await expect(page.getByText(/Deposit · 15.00 USD · Payment required/)).toBeVisible()
  expect(f.data.appointment_requests).toHaveLength(0)
})
