import { z } from 'zod'
import { validEmployeeSchedule } from '../../features/feature-showcase-web/employees/showcaseEmployeeScheduleDomain'
import { validateBookingSettings } from '../../features/feature-showcase-web/booking/showcaseBookingSettingsValidation'
import { isBookingReminderMode } from '../../features/feature-showcase-web/booking/showcaseBookingReminderDomain'
import { Failure } from '../booking-payments/runtime'
import { day, eq, newId, one, patch, rpc, scoped, text, time, uuid, version, type Operation } from './operations'
import { userRequest } from './security'
import { paymentAction } from './payment-bridge'

const shift = z.object({ start: time, end: time, breakStart: time.optional(), breakEnd: time.optional() }).strict()
const week = shift.extend({ weekday: z.number().int().min(0).max(6) })
const exception = z.discriminatedUnion('kind', [
  z.object({ date: day, kind: z.literal('off') }).strict(),
  shift.extend({ date: day, kind: z.literal('work') })
])
const employee = z.object({ name: text(100), active: z.boolean(), serviceIds: z.array(uuid).nullable(),
  weeklySchedule: z.array(week).max(7), dateExceptions: z.array(exception).max(366) }).strict()
const settings = z.object({
  expectedUpdatedAt: version.nullable(), enabled: z.boolean(), bookingWindowDays: z.number().int().min(1).max(7),
  availableHoursText: text(20), breakStartTime: time.nullable(), breakEndTime: time.nullable(),
  slotIntervalMinutes: z.union([z.literal(30),z.literal(60),z.literal(90),z.literal(120)]),
  closedDays: z.array(z.enum(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])).max(7),
  minimumNotice: z.enum(['No notice','1 hour','2 hours','6 hours','12 hours','1 day','2 days','3 days']), defaultDurationMinutes: z.number().int().min(1).max(1440),
  storeTimeZone: text(100), employeeBookingEnabled: z.boolean(), reminderMode: z.string().refine(isBookingReminderMode)
}).strict()
export const bookingOperations: Record<string, Operation> = {
  deposit_refund_retry: {
    schema: z.object({ bookingId: uuid }).strict(),
    run: (ctx, store, a) => paymentAction(ctx, store, 'retry_refund', { bookingId: a.bookingId })
  },
  booking_update: {
    schema: z.object({ id: uuid, expectedUpdatedAt: version, employeeId: uuid.nullable(),
      status: z.enum(['pending','confirmed','cancelled','completed','no_show']),
      date: day.optional(), time: time.optional() }).strict().refine(v => Boolean(v.date) === Boolean(v.time)),
    run: async (ctx, store, a) => rpc(ctx, 'ndjc_save_booking_changes', {
      p_store_id: store, p_booking_id: a.id, p_employee_id: a.employeeId, p_status: a.status,
      p_expected_updated_at: a.expectedUpdatedAt, p_preferred_date: a.date ?? null, p_preferred_time: a.time ?? null
    })
  },
  employee_save: {
    schema: z.object({ id: uuid.optional(), expectedUpdatedAt: version.optional(), employee }).strict()
      .refine(v => Boolean(v.id) === Boolean(v.expectedUpdatedAt)),
    run: async (ctx, store, a) => {
      if (!validEmployeeSchedule({ ...a.employee, id: a.id || '' })) throw new Failure(400, 'invalid_employee_schedule')
      const e = a.employee
      if (e.serviceIds?.length) {
        const rows = await userRequest(ctx.token, 'dishes?' + scoped(store) + '&id=in.(' + e.serviceIds.join(',') + ')&select=id')
        if (!Array.isArray(rows) || new Set(rows.map(r => r.id)).size !== new Set(e.serviceIds).size)
          throw new Failure(400, 'invalid_service')
      }
      const body = { name: e.name, active: e.active, service_ids: e.serviceIds,
        weekly_schedule: e.weeklySchedule, date_exceptions: e.dateExceptions }
      return a.id ? patch(ctx, 'store_employees', store, a.id, a.expectedUpdatedAt, body)
        : userRequest(ctx.token, 'store_employees', 'POST', { ...body, id: newId(), store_id: store })
    }
  },
  employee_remove: {
    schema: z.object({ id: uuid, expectedUpdatedAt: version }).strict(),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_remove_employee', { p_store_id: store, p_employee_id: a.id,
      p_expected_updated_at: a.expectedUpdatedAt })
  },
  booking_settings_save: {
    schema: settings,
    run: async (ctx, store, a) => {
      if (validateBookingSettings(a) || new Set(a.closedDays).size !== a.closedDays.length)
        throw new Failure(400, 'invalid_booking_settings')
      const [start, end] = a.availableHoursText.replace(/–/g, '-').split('-').map((x: string) => x.trim())
      const body = { enabled: a.enabled, booking_window_days: a.bookingWindowDays,
        available_start_time: start, available_end_time: end, break_start_time: a.breakStartTime,
        break_end_time: a.breakEndTime, slot_interval_minutes: a.slotIntervalMinutes, closed_days: a.closedDays,
        minimum_notice: a.minimumNotice, default_duration_minutes: a.defaultDurationMinutes,
        store_time_zone: a.storeTimeZone, employee_booking_enabled: a.employeeBookingEnabled, reminder_mode: a.reminderMode }
      if (!a.expectedUpdatedAt) return userRequest(ctx.token, 'appointment_settings', 'POST', { ...body, store_id: store })
      const rows = await userRequest(ctx.token, 'appointment_settings?' + scoped(store) +
        '&updated_at=' + eq(a.expectedUpdatedAt), 'PATCH', body)
      if (!Array.isArray(rows) || !rows.length) throw new Failure(409, 'record_changed')
      return rows
    }
  }
}
