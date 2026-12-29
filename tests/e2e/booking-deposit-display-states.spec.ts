import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

const paymentPath = '/functions/v1/booking_payments'

test('已知关闭押金时慢网与报价刷新失败不出现押金区域或重试按钮', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect.poll(() => fixture.requests.filter(r => r.path === paymentPath &&
    (r.body as { action?: string })?.action === 'quote').length).toBeGreaterThan(0)
  const release = fixture.holdNext('POST', paymentPath)
  try {
    fixture.respondNext('POST', paymentPath, 503)
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
    await expect(page.getByText(/Deposit ·|Payment required to reserve|Retry deposit details/)).toHaveCount(0)
  } finally { release() }
  await expect.poll(() => fixture.requests.filter(r => r.path === paymentPath &&
    (r.body as { action?: string })?.action === 'quote').length).toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry deposit details' })).toHaveCount(0)
})

test('开启押金但账户不可用时提示联系商家并禁止提交', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  const dish = fixture.data.dishes.find(d => d.id === 'dish-hair')!
  dish.booking_deposit_required = true
  const unavailable = { required: true, available: false, amount_minor: 1000, currency: 'usd', cancel_notice_hours: 24 }
  fixture.respondNext('POST', paymentPath, 200, unavailable)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await expect(page.getByText(/Please contact the business to book/)).toBeVisible()
  fixture.respondNext('POST', paymentPath, 200, unavailable)
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Booking deposit is currently unavailable. Please contact the business/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeDisabled()
  expect(fixture.data.appointment_requests).toHaveLength(0)
})
