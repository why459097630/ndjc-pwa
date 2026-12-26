import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bookingTimeZoneLabel, bookingTimeZoneOptions, initialBookingTimeZone, isBookingTimeZone, readDeviceBookingTimeZone
} from '../../../src/features/feature-showcase-web/booking/showcaseBookingTimeZoneDomain'

test('saved store time zone wins over the device, including UTC and legacy values', () => {
  assert.equal(initialBookingTimeZone('America/New_York', 'Asia/Tokyo'), 'America/New_York')
  assert.equal(initialBookingTimeZone('UTC', 'Asia/Tokyo'), 'UTC')
  assert.equal(initialBookingTimeZone('Legacy/Invalid', 'Asia/Tokyo'), 'Legacy/Invalid')
  assert.equal(initialBookingTimeZone(null, 'Asia/Tokyo'), 'Asia/Tokyo')
  assert.equal(initialBookingTimeZone(undefined, 'Invalid/City'), '')
  assert.equal(isBookingTimeZone(readDeviceBookingTimeZone()), true)
})

test('time zone search supports city names, IANA identifiers and invalid input', () => {
  assert.equal(isBookingTimeZone('America/Boston'), false)
  assert.equal(isBookingTimeZone('+01:00'), false)
  assert.ok(bookingTimeZoneOptions('america/new_york').includes('America/New_York'))
  assert.equal(isBookingTimeZone('America/New_York'), true)
  assert.ok(bookingTimeZoneOptions('Boston').includes('America/New_York'))
  assert.ok(bookingTimeZoneOptions('Tokyo').includes('Asia/Tokyo'))
  assert.ok(bookingTimeZoneOptions('America/New_York').includes('America/New_York'))
  assert.deepEqual(bookingTimeZoneOptions('no such city 123'), [])
  assert.ok(bookingTimeZoneLabel('America/New_York').startsWith('New York ('))
  assert.equal(bookingTimeZoneLabel('UTC'), 'UTC')
})
