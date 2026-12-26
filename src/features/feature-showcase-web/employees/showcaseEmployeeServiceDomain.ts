import type { ShowcaseEmployee } from '../../../contracts/showcase-ui/employees'

export function canAssignEmployeeToService(
  employee: Pick<ShowcaseEmployee, 'active' | 'serviceIds' | 'archived'>,
  serviceId: string | null | undefined
): boolean {
  if (!employee.active || employee.archived) return false
  // Null means all services. An empty list means no services.
  if (employee.serviceIds == null) return true
  return Boolean(serviceId && employee.serviceIds.includes(serviceId))
}
