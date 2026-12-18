import type { ShowcaseEmployee } from '../../../../contracts/showcase-ui/employees'
import { validEmployeeSchedule } from '../../employees/showcaseEmployeeScheduleDomain'

type Context = {
  requireStoreId: (id: string) => string
  restUrl: (path: string) => string
  encodeEq: (value: string) => string
  httpAuthGet: (url: string, storeId: string) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: string, prefer: string, storeId: string) => Promise<[number, string | null]>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
}

export class EmployeeRepository {
  constructor(private readonly context: Context) {}

  async load(storeIdInput: string): Promise<ShowcaseEmployee[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const [code, body] = await this.context.httpAuthGet(this.context.restUrl(
      'store_employees?select=id,name,active,weekly_schedule,date_exceptions,service_ids&store_id=' +
      this.context.encodeEq(storeId) + '&order=name.asc'), storeId)
    if (code < 200 || code >= 300) throw new Error('Unable to load employees.')
    return this.context.parseObjectArray(body).map(row => ({
      id: String(row.id), name: String(row.name), active: row.active === true,
      serviceIds: Array.isArray(row.service_ids) ? row.service_ids.map(String) : null,
      weeklySchedule: Array.isArray(row.weekly_schedule) ? row.weekly_schedule as ShowcaseEmployee['weeklySchedule'] : [],
      dateExceptions: Array.isArray(row.date_exceptions) ? row.date_exceptions as ShowcaseEmployee['dateExceptions'] : []
    }))
  }

  async save(storeIdInput: string, employee: ShowcaseEmployee): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!validEmployeeSchedule(employee)) return false
    const [code] = await this.context.httpAuthPost(this.context.restUrl('store_employees'),
      JSON.stringify({ id: employee.id, store_id: storeId, name: employee.name.trim(), active: employee.active,
        weekly_schedule: employee.weeklySchedule, date_exceptions: employee.dateExceptions,
        service_ids: employee.serviceIds ?? null }),
      'resolution=merge-duplicates,return=representation', storeId)
    return code >= 200 && code < 300
  }
}
