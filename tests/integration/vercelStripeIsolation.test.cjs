const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { createPaymentHarness, json } = require('../fixtures/vercelBookingPaymentsHarness.cjs')

test('database isolates test stores and leases only matching mode jobs', async () => {
  const db = new PGlite()
  const q = async (sql, args = []) => (await db.query(sql, args)).rows
  try {
    await db.exec([
      'create role anon; create role authenticated; create role service_role;',
      'create schema ndjc_private;',
      'create table stores(store_id text primary key);',
      'create table store_payment_accounts(store_id text primary key references stores, stripe_mode text not null);',
      'create table store_stripe_account_requests(store_id text references stores, stripe_mode text not null);',
      'create table appointment_requests(id uuid primary key, client_id text, status text);',
      'create table booking_deposit_payments(booking_id uuid primary key, store_id text references stores, ' +
        'stripe_mode text not null, state text, expires_at timestamptz, stripe_session_id text, ' +
        'refund_lease_until timestamptz, cleanup_lease_until timestamptz, notify_lease_until timestamptz, ' +
        'notify_pending boolean default false, updated_at timestamptz default now());',
      "insert into stores values ('existing_test'),('new_test'),('live');",
      "insert into store_payment_accounts values ('existing_test','test');"
    ].join('\n'))
    const file = readdirSync('supabase/migrations').find(n => n.endsWith('_vercel_stripe_payment_isolation.sql'))
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
    assert.equal((await q("select ndjc_stripe_store_mode('existing_test') m"))[0].m, 'test')
    assert.equal((await q("select ndjc_stripe_store_mode('live') m"))[0].m, 'live')
    await assert.rejects(q("insert into store_payment_accounts values ('live','test')"), /mode mismatch/)
    await assert.rejects(q("insert into store_payment_accounts values ('existing_test','live')"), /mode mismatch|duplicate key/)
    await q("insert into stripe_payment_test_stores values ('new_test')")
    await q("insert into store_payment_accounts values ('new_test','test')")
    await assert.rejects(q("delete from stripe_payment_test_stores where store_id='new_test'"), /before payment records/)
    await q("insert into booking_deposit_payments(booking_id,store_id,stripe_mode,state) values ('11111111-1111-1111-1111-111111111111','new_test','test','refund_pending'),('22222222-2222-2222-2222-222222222222','live','live','refund_pending')")
    assert.equal((await q("select * from ndjc_claim_deposit_refunds_v2('test')")).length, 1)
    assert.equal((await q("select refund_lease_until from booking_deposit_payments where store_id='live'"))[0].refund_lease_until, null)
    assert.equal((await q("select * from ndjc_claim_deposit_refunds_v2('live')")).length, 1)
  } finally { await db.close() }
})
test('server rejects cross-mode stores before contacting Stripe', async () => {
  let stripeCalls = 0
  const { load } = createPaymentHarness(async url => {
    if (url.includes('stripe.com')) stripeCalls++
    if (url.endsWith('/auth/v1/user')) return json({ id: 'merchant' })
    if (url.includes('/rpc/can_manage_store') || url.includes('/rpc/can_write_store')) return json(true)
    throw Error(url)
  }, {}, 'live')
  const res = await load('handler').handlePaymentAction(new Request('https://pwa.example/api/booking-payments', {
    method: 'POST', headers: { authorization: 'Bearer user.token.jwt' },
    body: JSON.stringify({ storeId: 'live', action: 'create_stripe_account', country: 'US' })
  }))
  assert.equal(res.status, 409)
  assert.equal((await res.json()).error, 'stripe_mode_mismatch')
  assert.equal(stripeCalls, 0)
})
