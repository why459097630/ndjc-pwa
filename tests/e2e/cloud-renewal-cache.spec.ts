import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn, otherStore, otherEmail } from './business-fixture'

const endpoint = '/api/merchant-cloud-renewal'
const periods = (long = 17900) => [
  { id: '30d', days: 30, amountCents: 3900 },
  { id: '90d', days: 90, amountCents: 9900 },
  { id: '180d', days: 180, amountCents: long }
]
const quote = (long = 17900, end = '2040-01-01T00:00:00Z') => ({
  ok: true, currency: 'USD', periods: periods(long),
  store: { store_id: fixtureStore, service_end_at: end, delete_at: null, service_status: 'active' }
})

test('首次加载显示等待，再次进入先显示价格并复用 Admin 状态', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores[0], { service_end_at: '2031-06-01T00:00:00Z', service_status: 'active' })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const release = f.holdNext('POST', endpoint)
  f.respondNext('POST', endpoint, 200, quote())
  try {
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect(page.getByText('Loading renewal prices…')).toBeVisible()
    await expect(page.getByRole('radio')).toHaveCount(0)
    await expect(page.getByText('Current expiry', { exact: true }).first().locator('..')).toContainText('2031')
  } finally { release() }
  await expect(page.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const releaseAgain = f.holdNext('POST', endpoint)
  f.respondNext('POST', endpoint, 200, quote(19900))
  try {
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect(page.getByRole('radio')).toHaveCount(3)
    await expect(page.getByText('Updating prices…')).toHaveCount(0)
    await expect(page.getByText('Loading renewal prices…')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
    await expect(page.getByText('Current expiry', { exact: true }).first().locator('..')).toContainText('2031')
  } finally { releaseAgain() }
  await expect(page.getByRole('button', { name: /Continue with PayPal.*199/ })).toBeEnabled()
})

test('刷新失败保留价格，重试后恢复付款', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  f.failNext('POST', endpoint)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByText('Unable to reach the cloud renewal service.')).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Retry status' })).toBeEnabled()
  await page.getByRole('radio', { name: /90 days/ }).check()
  await page.getByRole('button', { name: 'Retry status' }).click()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await expect(page.getByRole('radio', { name: /90 days/ })).toBeChecked()
})

test('付款前价格改变要求重新确认，确认后才创建订单', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => {
    window.open = () => ({ opener: null, location: { href: '' }, close() {} }) as unknown as Window
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  f.data.fixture_renewal_prices = [{ periods: periods(19900), currency: 'USD' }]
  const checkouts = () => f.requests.filter(r => r.path === endpoint && (r.body as { action?: string })?.action === 'checkout')
  await page.getByRole('button', { name: /^Continue with PayPal/ }).click()
  await expect(page.getByText(/Prices changed/)).toBeVisible()
  expect(checkouts()).toHaveLength(0)
  await page.getByRole('button', { name: /Continue with PayPal.*199/ }).click()
  await expect(page.getByText(/Complete payment in PayPal/)).toBeVisible()
  expect(checkouts()).toHaveLength(1)
  expect(checkouts()[0].body).toMatchObject({ renewId: '180d' })
})

test('离开页面后的迟到报价不能覆盖新报价', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  const release = f.holdNext('POST', endpoint)
  const lateResponse = page.waitForResponse(async r => r.url().includes(endpoint) &&
    (await r.json().catch(() => null))?.periods?.[2]?.amountCents === 17900)
  try {
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect.poll(() => f.requests.filter(r => r.path === endpoint).length).toBe(1)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    f.respondNext('POST', endpoint, 200, quote(19900))
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect(page.getByRole('button', { name: /Continue with PayPal.*199/ })).toBeEnabled()
    f.respondNext('POST', endpoint, 200, quote(17900))
  } finally { release() }
  await lateResponse
  await expect.poll(() => page.evaluate(() => Object.entries(localStorage)
    .filter(([key]) => key.startsWith('ndjc:cloud-renewal-prices:v1:'))
    .map(([, value]) => JSON.parse(value).periods[2].amountCents))).toEqual([19900])
  await expect(page.getByRole('button', { name: /Continue with PayPal.*199/ })).toBeEnabled()
})

test('切换商户后不显示前一商户报价', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
  await expect(page.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('button', { name: /^Continue with PayPal/ })).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Sign out/ }).click()
  await expect(page.getByRole('button', { name: 'Open store admin' })).toBeVisible()
  await page.goto('/pwa/' + otherStore)
  await signIn(page, otherEmail)
  const release = f.holdNext('POST', endpoint)
  try {
    await page.getByRole('button', { name: 'Cloud status and renewal' }).click()
    await expect(page.getByText('Loading renewal prices…')).toBeVisible()
    await expect(page.getByRole('radio')).toHaveCount(0)
  } finally { release() }
  await expect(page.getByRole('radio')).toHaveCount(3)
})
