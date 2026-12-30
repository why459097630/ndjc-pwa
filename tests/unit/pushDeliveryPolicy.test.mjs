import test from 'node:test'
import assert from 'node:assert/strict'
import { pushDeliveryOutcome } from '../../supabase/functions/_shared/pushDeliveryPolicy.ts'

test('only expired subscriptions are removed', () => {
  for (const status of [404, 410])
    assert.deepEqual(pushDeliveryOutcome({ ok: false, status }), { outcome: 'dead', removeSubscription: true })
  for (const status of [400, 413, 422])
    assert.deepEqual(pushDeliveryOutcome({ ok: false, status }), { outcome: 'dead', removeSubscription: false })
  for (const status of [0, 401, 403, 429, 500, 503])
    assert.deepEqual(pushDeliveryOutcome({ ok: false, status }), { outcome: 'retry', removeSubscription: false })
  assert.deepEqual(pushDeliveryOutcome({ ok: true, status: 201 }), { outcome: 'sent', removeSubscription: false })
})
