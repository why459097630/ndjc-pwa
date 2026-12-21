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

export function employeeScheduleFieldErrors(employee: ShowcaseEmployee): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!employee.name.trim()) errors.name = 'Name is required.'
  else if (employee.name.trim().length > 100) errors.name = 'Name must be 100 characters or fewer.'

  function checkShift(shift: EmployeeShift, prefix: string) {
    if (!timePattern.test(shift.start)) errors[prefix + '.start'] = 'Start time is required.'
    if (!timePattern.test(shift.end)) errors[prefix + '.end'] = 'End time is required.'
    else if (timePattern.test(shift.start) && shift.start >= shift.end)
      errors[prefix + '.end'] = 'End time must be after start time.'
    if (shift.breakStart || shift.breakEnd) {
      if (!shift.breakStart || !timePattern.test(shift.breakStart))
        errors[prefix + '.breakStart'] = 'Break start time is required.'
      if (!shift.breakEnd || !timePattern.test(shift.breakEnd))
        errors[prefix + '.breakEnd'] = 'Break end time is required.'
      if (shift.breakStart && shift.breakEnd && !validEmployeeShift(shift) &&
          !errors[prefix + '.start'] && !errors[prefix + '.end'])
        errors[prefix + '.breakEnd'] = 'Break must fall within working hours.'
    }
  }

  for (const shift of employee.weeklySchedule) checkShift(shift, 'week.' + shift.weekday)
  const dates = new Set<string>()
  employee.dateExceptions.forEach((exception, index) => {
    const prefix = 'date.' + index
    const parsed = new Date(exception.date + 'T00:00:00Z')
    if (!exception.date) errors[prefix] = 'Date is required.'
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(exception.date) || !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== exception.date) errors[prefix] = 'Enter a valid date.'
    else if (dates.has(exception.date)) errors[prefix] = 'This date is already included.'
    dates.add(exception.date)
    if (exception.kind === 'work') checkShift(exception, prefix)
  })
  if (!validEmployeeSchedule(employee) && !Object.keys(errors).length)
    errors.schedule = 'Check the weekly schedule and date exceptions.'
  return errors
}
