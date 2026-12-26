import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canAssignEmployeeToService } from '../../../src/features/feature-showcase-web/employees/showcaseEmployeeServiceDomain'
import { validEmployeeSchedule, validEmployeeShift } from '../../../src/features/feature-showcase-web/employees/showcaseEmployeeScheduleDomain'

test('employee shifts reject overnight, partial and out-of-range breaks @EMP-04', () => {
  assert.equal(validEmployeeShift({ start: '09:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' }), true)
  assert.equal(validEmployeeShift({ start: '22:00', end: '02:00' }), false)
  assert.equal(validEmployeeShift({ start: '09:00', end: '17:00', breakStart: '12:00' }), false)
  assert.equal(validEmployeeShift({ start: '09:00', end: '17:00', breakStart: '08:00', breakEnd: '13:00' }), false)
})

test('weekly and date exceptions reject duplicates and invalid dates @EMP-05', () => {
  const employee = { id: 'id', name: 'Alex', active: true,
    weeklySchedule: [{ weekday: 0, start: '09:00', end: '17:00' }], dateExceptions: [] }
  assert.equal(validEmployeeSchedule(employee), true)
  assert.equal(validEmployeeSchedule({ ...employee, weeklySchedule: [...employee.weeklySchedule, ...employee.weeklySchedule] }), false)
  assert.equal(validEmployeeSchedule({ ...employee, dateExceptions: [{ date: '2027-02-30', kind: 'off' }] }), false)
})

test('employee assignment respects active status and service restrictions @APPT-03 @BOOKADMIN-03', () => {
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: null }, 'cut'), true)
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: ['cut'] }, 'cut'), true)
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: ['massage'] }, 'cut'), false)
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: [] }, 'cut'), false)
  assert.equal(canAssignEmployeeToService({ active: false, serviceIds: null }, 'cut'), false)
  assert.equal(canAssignEmployeeToService({ active: true, archived: true, serviceIds: null }, 'cut'), false)
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: ['cut'] }, null), false)
  assert.equal(canAssignEmployeeToService({ active: true, serviceIds: null }, null), true)
})
