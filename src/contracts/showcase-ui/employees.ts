export type EmployeeShift = {
  start: string
  end: string
  breakStart?: string
  breakEnd?: string
}

export type EmployeeWeekShift = EmployeeShift & { weekday: number }
export type EmployeeException = { date: string; kind: 'off' } |
  (EmployeeShift & { date: string; kind: 'work' })

export type ShowcaseEmployee = {
  id: string
  name: string
  active: boolean
  weeklySchedule: EmployeeWeekShift[]
  dateExceptions: EmployeeException[]
}

export type ShowcaseEmployeeManagement = {
  load: () => Promise<ShowcaseEmployee[]>
  save: (employee: ShowcaseEmployee) => Promise<boolean>
}
