import { test, expect } from '@playwright/test'

test('Vercel 支付入口拒绝未认证请求', async ({ request }) => {
  const invalid = await request.post('/api/booking-payments', { data: { action: 'payment_accounts_status' } })
  expect(invalid.status()).toBe(400)
  const merchant = await request.post('/api/booking-payments', {
    data: { storeId: 'test-store', action: 'payment_accounts_status' }
  })
  expect(merchant.status()).toBe(401)
  const worker = await request.post('/api/booking-payments/worker')
  expect(worker.status()).toBe(403)
  const webhook = await request.post('/api/booking-payments/webhook', { data: '{}' })
  expect([400, 503]).toContain(webhook.status())
})
