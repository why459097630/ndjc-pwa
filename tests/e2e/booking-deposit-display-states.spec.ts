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

test('旧目录没有报价时等待完整预约内容，详情与预约共用请求', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context, { omitCatalogDepositQuotes: true })
  fixture.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  fixture.data.dishes.find(d => d.id === 'dish-hair')!.booking_deposit_required = true
  const release = fixture.holdNext('POST', paymentPath)
  try {
    await page.goto('/pwa/' + fixtureStore)
    await page.getByText('Test Haircut', { exact: true }).click()
    await page.getByRole('button', { name: 'Book appointment' }).click()
    await expect(page.getByPlaceholder('Enter your name')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Submit request' })).toHaveCount(0)
  } finally { release() }
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
  await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
  expect(fixture.requests.filter(r => r.path === paymentPath &&
    (r.body as { action?: string })?.action === 'quote')).toHaveLength(1)
})

test('旧目录报价失败后可重试，关闭押金后改变规则须重新确认', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context, { omitCatalogDepositQuotes: true })
  fixture.failAlways('POST', paymentPath)
  await page.clock.setFixedTime(new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'))
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText(/Booking details could not be verified/)).toBeVisible()
  fixture.clearFailure('POST', paymentPath)
  await page.getByRole('button', { name: 'Retry booking details' }).click()
  await expect(page.getByPlaceholder('Enter your name')).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByPlaceholder('Enter your name').fill('Test guest')
  await page.getByPlaceholder('Enter phone, email, or social account').fill('guest@example.test')
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Submit request' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  fixture.data.fixture_deposit_settings = [{ enabled: true, currency: 'usd', cancel_notice_hours: 24,
    default_mode: 'fixed', default_value: 1000 }]
  fixture.data.dishes.find(d => d.id === 'dish-hair')!.booking_deposit_required = true
  await dialog.getByRole('button', { name: 'Confirm booking request' }).click()
  await expect(page.getByText(/deposit or refund policy changed/i)).toBeVisible()
  await expect(page.getByText(/Deposit · 10.00 USD · Payment required/)).toBeVisible()
  expect(fixture.data.appointment_requests).toHaveLength(0)
})
