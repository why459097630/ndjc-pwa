import type { EmployeeShift, ShowcaseEmployee } from '../../../contracts/showcase-ui/employees'

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

export function validEmployeeShift(shift: EmployeeShift): boolean {
  if (!timePattern.test(shift.start) || !timePattern.test(shift.end) || shift.start >= shift.end) return false
  if (!shift.breakStart && !shift.breakEnd) return true
  return Boolean(shift.breakStart && shift.breakEnd && timePattern.test(shift.breakStart) &&
    timePattern.test(shift.breakEnd) && shift.start <= shift.breakStart &&
    shift.breakStart < shift.breakEnd && shift.breakEnd <= shift.end)
}

export function validEmployeeSchedule(employee: ShowcaseEmployee): boolean {
  if (!employee.name.trim() || employee.name.trim().length > 100) return false
  const weekdays = new Set<number>()
  for (const shift of employee.weeklySchedule) {
    if (!Number.isInteger(shift.weekday) || shift.weekday < 0 || shift.weekday > 6 ||
        weekdays.has(shift.weekday) || !validEmployeeShift(shift)) return false
    weekdays.add(shift.weekday)
  }
  const dates = new Set<string>()
  for (const exception of employee.dateExceptions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exception.date) || dates.has(exception.date)) return false
    const parsed = new Date(exception.date + 'T00:00:00Z')
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== exception.date) return false
    if (exception.kind === 'work' && !validEmployeeShift(exception)) return false
    dates.add(exception.date)
  }
  return employee.dateExceptions.length <= 366
}
