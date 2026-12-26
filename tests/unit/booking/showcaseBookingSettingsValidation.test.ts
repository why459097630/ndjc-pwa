import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateBookingSettings } from '../../../src/features/feature-showcase-web/booking/showcaseBookingSettingsValidation'
import type { ShowcaseAppointmentSettingsSaveInput } from '../../../src/contracts/showcase-ui/booking'

const valid: ShowcaseAppointmentSettingsSaveInput = {
  enabled: true, bookingWindowDays: 7, availableHoursText: '09:00 - 17:00',
  slotIntervalMinutes: 30, closedDays: [], minimumNotice: 'No notice',
  defaultDurationMinutes: 30, storeTimeZone: 'America/New_York', reminderMode: 'off'
}

test('booking settings validate required time zone and available hours', () => {
  assert.equal(validateBookingSettings(valid), null)
  assert.equal(validateBookingSettings({ ...valid, storeTimeZone: '' })?.field, 'zone')
  assert.equal(validateBookingSettings({ ...valid, storeTimeZone: 'America/Boston' })?.field, 'zone')
  assert.equal(validateBookingSettings({ ...valid, availableHoursText: '25:00 - 17:00' })?.field, 'hoursStart')
  assert.equal(validateBookingSettings({ ...valid, availableHoursText: '17:00 - 09:00' })?.field, 'hoursEnd')
  assert.equal(validateBookingSettings({ ...valid, availableHoursText: '09:00 - 09:00' })?.field, 'hoursEnd')
})

test('breaks must be complete and within available hours', () => {
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: null, breakEndTime: null }), null)
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: '', breakEndTime: '' })?.field, 'breakStart')
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: '08:00', breakEndTime: '12:00' })?.field, 'breakStart')
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: '12:00', breakEndTime: '18:00' })?.field, 'breakEnd')
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: '12:00', breakEndTime: '12:00' })?.field, 'breakEnd')
  assert.equal(validateBookingSettings({ ...valid, breakStartTime: '12:00', breakEndTime: '13:00' }), null)
})

test('service duration remains bounded', () => {
  for (const duration of [0, 1441, 1.5]) {
    assert.equal(validateBookingSettings({ ...valid, defaultDurationMinutes: duration })?.field, 'duration')
  }
})
