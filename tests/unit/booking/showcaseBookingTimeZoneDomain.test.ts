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

test('time zone options include the saved and device zones once, with readable labels', () => {
  assert.equal(isBookingTimeZone('America/Boston'), false)
  assert.equal(isBookingTimeZone('+01:00'), false)
  assert.equal(isBookingTimeZone('America/New_York'), true)
  const options = bookingTimeZoneOptions('America/New_York', 'Asia/Tokyo')
  assert.ok(options.includes('America/New_York'))
  assert.ok(options.includes('Asia/Tokyo'))
  assert.equal(options.length, new Set(options).size)
  assert.ok(bookingTimeZoneLabel('America/New_York').startsWith('New York ('))
  assert.equal(bookingTimeZoneLabel('UTC'), 'UTC')
})

test('time zone dropdown remains available without Intl.supportedValuesOf', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'supportedValuesOf')
  try {
    Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true })
    const options = bookingTimeZoneOptions()
    for (const zone of ['UTC', 'America/New_York', 'Europe/Madrid', 'Asia/Tokyo']) assert.ok(options.includes(zone))
    assert.ok(options.every(isBookingTimeZone))
  } finally {
    if (descriptor) Object.defineProperty(Intl, 'supportedValuesOf', descriptor)
    else Reflect.deleteProperty(Intl, 'supportedValuesOf')
  }
})
