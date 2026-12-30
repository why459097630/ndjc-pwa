import test from 'node:test'
import assert from 'node:assert/strict'
import { drainPushQueue } from '../../supabase/functions/_shared/drainPushQueue.ts'

test('draining is bounded and limits concurrent sends', async () => {
  let claims = 0, active = 0, peak = 0
  const result = await drainPushQueue({
    batchSize: 8,
    now: () => 0,
    claim: async () => {
      const offset = 8 * claims++
      return { leases: Array.from({ length: 8 }, (_, i) => i + offset) }
    },
    process: async () => {
      active++; peak = Math.max(peak, active)
      await new Promise(resolve => setTimeout(resolve, 1))
      active--
      return 'sent'
    }
  })
  assert.equal(result.claimed, 32)
  assert.equal(result.sent, 32)
  assert.equal(peak, 4)
})

test('short batches, claim errors and thrown sends stop safely', async () => {
  let claims = 0
  const result = await drainPushQueue({
    batchSize: 2, now: () => 0,
    claim: async () => ++claims === 1 ? { leases: [1, 2] } : { leases: [], error: { code: '42501' } },
    process: async n => { if (n === 2) throw Error('offline'); return 'sent' }
  })
  assert.deepEqual(result, { claimed: 2, sent: 1, failed: 1, claimError: { code: '42501' } })
  let clock = 0
  const timed = await drainPushQueue({
    batchSize: 1, now: () => clock,
    claim: async () => ({ leases: [1] }),
    process: async () => { clock = 25000; return 'sent' }
  })
  assert.equal(timed.claimed, 1)
})
