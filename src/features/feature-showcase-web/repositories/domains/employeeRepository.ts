import type { EmployeeRemovalPlan, ShowcaseEmployee } from '../../../../contracts/showcase-ui/employees'
import { validEmployeeSchedule } from '../../employees/showcaseEmployeeScheduleDomain'

type Context = {
  requireStoreId: (id: string) => string
  restUrl: (path: string) => string
  encodeEq: (value: string) => string
  httpAuthGet: (url: string, storeId: string) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: string, prefer: string, storeId: string) => Promise<[number, string | null]>
  httpAuthPatch: (url: string, body: string, prefer: string, storeId: string) => Promise<[number, string | null]>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
}

export class EmployeeRepository {
  constructor(private readonly context: Context) {}

  async load(storeIdInput: string, includeArchived = false): Promise<ShowcaseEmployee[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const [code, body] = await this.context.httpAuthGet(this.context.restUrl(
      'store_employees?select=id,name,active,weekly_schedule,date_exceptions,service_ids,updated_at,is_archived&store_id=' +
      this.context.encodeEq(storeId) + (includeArchived ? '' : '&is_archived=eq.false') + '&order=name.asc'), storeId)
    if (code < 200 || code >= 300) throw new Error('Unable to load employees.')
    return this.context.parseObjectArray(body).map(row => ({
      id: String(row.id), version: typeof row.updated_at === 'string' ? row.updated_at : null, name: String(row.name),
      active: row.active === true && row.is_archived !== true, archived: row.is_archived === true,
      serviceIds: Array.isArray(row.service_ids) ? row.service_ids.map(String) : null,
      weeklySchedule: Array.isArray(row.weekly_schedule) ? row.weekly_schedule as ShowcaseEmployee['weeklySchedule'] : [],
      dateExceptions: Array.isArray(row.date_exceptions) ? row.date_exceptions as ShowcaseEmployee['dateExceptions'] : []
    }))
  }

  async save(storeIdInput: string, employee: ShowcaseEmployee): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!validEmployeeSchedule(employee)) return false
    const body = JSON.stringify({ id: employee.id, store_id: storeId, name: employee.name.trim(), active: employee.active,
      weekly_schedule: employee.weeklySchedule, date_exceptions: employee.dateExceptions, service_ids: employee.serviceIds ?? null })
    const url = this.context.restUrl('store_employees')
    const [code, response] = employee.version
      ? await this.context.httpAuthPatch(url + '?store_id=' + this.context.encodeEq(storeId) +
          '&id=' + this.context.encodeEq(employee.id) + '&updated_at=' + this.context.encodeEq(employee.version) + '&is_archived=eq.false',
          body, 'return=representation', storeId)
      : await this.context.httpAuthPost(url, body, 'return=representation', storeId)
    if (code === 409 || (code >= 200 && code < 300 && !this.context.parseObjectArray(response).length)) {
      throw new Error('Employee changed on another device. Refresh and review your changes.')
    }
    return code >= 200 && code < 300
  }

  private async removalRpc(storeIdInput: string, employee: ShowcaseEmployee, execute: boolean): Promise<EmployeeRemovalPlan> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!employee.version) throw new Error('Employee changed on another device. Refresh and review your changes.')
    const url = this.context.restUrl('rpc/' + (execute ? 'ndjc_remove_employee' : 'ndjc_employee_removal_plan'))
    const [code, body] = await this.context.httpAuthPost(url, JSON.stringify({
      p_store_id: storeId, p_employee_id: employee.id, p_expected_updated_at: employee.version
    }), 'return=representation', storeId)
    if (code === 409 || (body && body.includes('Employee has changed')))
      throw new Error('Employee changed on another device. Refresh and review your changes.')
    if (body && body.includes('Employee has upcoming appointments'))
      throw new Error('This employee has upcoming appointments. Please reassign or cancel them before deleting this employee.')
    if (code < 200 || code >= 300) throw new Error('Unable to delete employee. Please try again.')
    let result: unknown
    try { result = JSON.parse(body || 'null') } catch { result = null }
    if (result !== 'blocked' && result !== 'archive' && result !== 'delete') throw new Error('Unable to delete employee. Please try again.')
    return result
  }

  async removalPlan(storeId: string, employee: ShowcaseEmployee): Promise<EmployeeRemovalPlan> {
    return this.removalRpc(storeId, employee, false)
  }

  async remove(storeId: string, employee: ShowcaseEmployee): Promise<void> {
    const result = await this.removalRpc(storeId, employee, true)
    if (result === 'blocked') throw new Error('This employee has upcoming appointments. Please reassign or cancel them before deleting this employee.')
  }
}
