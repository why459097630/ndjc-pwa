import test from 'node:test'
import assert from 'node:assert/strict'
import { merchantBookingStatusPolicy as policy, MERCHANT_NO_SHOW_GRACE_MS as grace } from '../../../src/features/feature-showcase-web/booking/merchantBookingStatusPolicy'

const start = Date.parse('2027-01-01T10:00:00Z')
test('active bookings expose only time-appropriate actions', () => {
  for (const status of ['Pending', 'Confirmed']) {
    assert.deepEqual(policy(status, start, start - 1).allowed, ['Pending', 'Confirmed', 'Cancelled'])
    assert.equal(policy(status, start, start - 1).canEditSchedule, true)
    assert.deepEqual(policy(status, start, start).allowed, ['Completed', 'Cancelled'])
    assert.equal(policy(status, start, start).canEditSchedule, false)
    assert.equal(policy(status, start, start + grace - 1).allowed.includes('No-show'), false)
    assert.deepEqual(policy(status, start, start + grace).allowed, ['Completed', 'No-show', 'Cancelled'])
    assert.equal(policy(status, start, start - 1).nextBoundary, start)
    assert.equal(policy(status, start, start).nextBoundary, start + grace)
    assert.equal(policy(status, start, start + grace).nextBoundary, null)
  }
})
test('terminal and unknown-time bookings cannot be rescheduled or changed unsafely', () => {
  for (const status of ['Completed', 'No-show', 'Cancelled', 'Cancelled by customer']) {
    assert.deepEqual(policy(status, start, start + grace).allowed, [])
    assert.equal(policy(status, start, start).canEditSchedule, false)
  }
  for (const unknown of [null, undefined, NaN]) {
    assert.deepEqual(policy('Pending', unknown, start).allowed, ['Cancelled'])
    assert.equal(policy('Pending', unknown, start).canEditSchedule, false)
  }
})
