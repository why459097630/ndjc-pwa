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
  version?: string | null
  name: string
  active: boolean
  archived?: boolean
  serviceIds?: string[] | null
  weeklySchedule: EmployeeWeekShift[]
  dateExceptions: EmployeeException[]
}

export type EmployeeRemovalPlan = 'blocked' | 'archive' | 'delete'

export type ShowcaseEmployeeManagement = {
  readCached?: () => ShowcaseEmployee[] | undefined
  readCachedServices?: () => EmployeeOption[] | undefined
  readCachedForBookings?: () => ShowcaseEmployee[] | undefined
  load: () => Promise<ShowcaseEmployee[]>
  loadForBookings: () => Promise<ShowcaseEmployee[]>
  loadServices: () => Promise<EmployeeOption[]>
  save: (employee: ShowcaseEmployee) => Promise<boolean>
  removalPlan: (employee: ShowcaseEmployee) => Promise<EmployeeRemovalPlan>
  remove: (employee: ShowcaseEmployee) => Promise<void>
  validate: (employee: ShowcaseEmployee) => Record<string, string>
}

export type ShowcaseEmployeeManagerActions = {
  management: ShowcaseEmployeeManagement
  refreshRevision?: number
  readOnly?: boolean
  onBack: () => void
  onBackToHome: () => void
}

export type EmployeeOption = { id: string; name: string }
