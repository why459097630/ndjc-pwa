import type { CloudBookingAvailability, CloudAppointmentFilterRow, CloudAppointmentRequest, CloudAppointmentSettings, ShowcaseRepositoryJson } from '../showcaseRepositoryCommon'
import { SHOWCASE_PAGE_SIZE } from '../showcaseRepositoryCommon'
import { jsonBoolean, jsonNullableString, jsonNumber, jsonString, parseStringArray, safeParseJsonObject } from '../shared/responseParser'
import { parseIsoMillis } from '../../showcaseDateTime'
import { isBookingReminderMode } from '../../booking/showcaseBookingReminderDomain'
import { normalizeDishBookingDurationMinutes } from '../../showcaseModels'

type BookingRepositoryContext = {
  requireStoreId: (storeId: string | null | undefined) => string
  encodeEq: (value: string) => string
  urlEncode: (value: string) => string
  appointmentSettingsTable: () => string
  appointmentRequestsTable: () => string
  buildSelectUrl: (table: string, query: string) => string
  restUrl: (path: string) => string
  executeOnce: <T>(label: string, block: () => Promise<T>, fallback: T) => Promise<T>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
  parseFirstObject: (body: string | null) => Record<string, unknown> | null
  httpGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpPatch: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPatch: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  recordUpsertResult: (code: number, body: string | null) => void
}

export type BookingCalendarDateQuery = {
  storeId: string
  clientId?: string
  merchant: boolean
  status?: string | null
  cancelledBy?: string | null
  cancelledByNot?: string | null
  serviceTitle?: string | null
  employee?: string | null
  calendarOnly?: boolean
}

export class BookingRepository {
  constructor(private readonly context: BookingRepositoryContext) {}

  async fetchBookingBadge(input: {
    storeId: string; clientId?: string; merchant: boolean; today: string
    seenKeys?: string[]; includeKeys?: boolean
  }): Promise<{ count: number; keys: string[] }> {
    const storeId = this.context.requireStoreId(input.storeId)
    const payload = {
      p_store_id: storeId, p_client_id: input.merchant ? null : input.clientId || null,
      p_merchant: input.merchant, p_today: input.today,
      p_seen_keys: input.seenKeys || [], p_include_keys: Boolean(input.includeKeys)
    }
    const url = this.context.restUrl('rpc/ndjc_booking_badge')
    const [code, body] = input.merchant
      ? await this.context.httpAuthPost(url, payload, null, storeId)
      : await this.context.httpPost(url, payload, null, storeId, input.clientId)
    if (code < 200 || code >= 300 || !body) throw new Error('Unable to refresh booking alerts.')
    const row = safeParseJsonObject(body)
    if (!row || typeof row.count !== 'number' || !Array.isArray(row.keys)) throw new Error('Invalid booking alert response.')
    return { count: Math.max(0, row.count), keys: row.keys.filter((key): key is string => typeof key === 'string') }
  }

  async fetchDepositQuote(storeId: string, clientId: string, dishId: string): Promise<unknown> {
    const [code, body] = await this.context.httpPost(this.context.restUrl('rpc/ndjc_booking_deposit_quote'),
      { p_store_id: storeId, p_dish_id: dishId }, null, storeId, clientId)
    if (code < 200 || code >= 300 || !body) throw new Error('Deposit quote unavailable.')
    return JSON.parse(body) as unknown
  }

  private async attachDepositSummaries(rows: CloudAppointmentRequest[], storeId: string, merchant: boolean, clientId?: string) {
    for (let offset = 0; offset < rows.length; offset += 200) {
      const page = rows.slice(offset, offset + 200)
      try {
        const url = this.context.restUrl('rpc/ndjc_booking_deposit_summary_v3')
        const payload = { p_store_id: storeId, p_ids: page.map(row => row.id) }
        const [code, body] = merchant
          ? await this.context.httpAuthPost(url, payload, null, storeId)
          : await this.context.httpPost(url, payload, null, storeId, clientId)
        if (code < 200 || code >= 300 || !body) {
          page.forEach(row => { row.depositStatusUnavailable = true })
          continue
        }
        const summaries = new Map(this.context.parseObjectArray(body).map(s => [String(s.booking_id), s]))
        for (const row of page) {
          const s = summaries.get(row.id)
          if (!s) continue
          row.deposit = { state: String(s.state) as NonNullable<CloudAppointmentRequest['deposit']>['state'],
            amountMinor: Number(s.amount_minor), refundedMinor: Number(s.refunded_minor), currency: String(s.currency),
            ...(s.cancel_notice_hours == null ? {} : { cancelNoticeHours: Number(s.cancel_notice_hours) }),
            ...(typeof s.expires_at === 'string' ? { expiresAt: s.expires_at } : {}) }
        }
      } catch {
        page.forEach(row => { row.depositStatusUnavailable = true })
      }
    }
    return rows
  }

  private parseAppointmentSettings(raw: Record<string, unknown>, storeIdFallback: string): CloudAppointmentSettings {
    return {
      version: jsonNullableString(raw, 'updated_at'),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      enabled: jsonBoolean(raw, 'enabled', true),
      bookingWindowDays: jsonNumber(raw, 'booking_window_days', 7),
      availableStartTime: jsonString(raw, 'available_start_time', '09:00'),
      availableEndTime: jsonString(raw, 'available_end_time', '18:00'),
      breakStartTime: jsonNullableString(raw, 'break_start_time'),
      breakEndTime: jsonNullableString(raw, 'break_end_time'),
      slotIntervalMinutes: jsonNumber(raw, 'slot_interval_minutes', 30),
      closedDays: parseStringArray(raw.closed_days),
      minimumNotice: jsonString(raw, 'minimum_notice', 'No notice'),
      defaultDurationMinutes: jsonNumber(raw, 'default_duration_minutes', 30),
      storeTimeZone: jsonNullableString(raw, 'store_time_zone'),
      employeeBookingEnabled: raw.employee_booking_enabled === true,
      reminderMode: isBookingReminderMode(raw.reminder_mode) ? raw.reminder_mode : 'off',
      updatedAt: parseIsoMillis(raw.updated_at)
    }
  }

  private appointmentSettingsPayload(settings: CloudAppointmentSettings): Record<string, ShowcaseRepositoryJson> {
    return {
      store_id: settings.storeId,
      enabled: settings.enabled,
      booking_window_days: settings.bookingWindowDays,
      available_start_time: settings.availableStartTime,
      available_end_time: settings.availableEndTime,
      ...(settings.breakStartTime === undefined ? {} : { break_start_time: settings.breakStartTime }),
      ...(settings.breakEndTime === undefined ? {} : { break_end_time: settings.breakEndTime }),
      slot_interval_minutes: settings.slotIntervalMinutes,
      closed_days: settings.closedDays,
      minimum_notice: settings.minimumNotice,
      ...(settings.defaultDurationMinutes === undefined ? {} : { default_duration_minutes: settings.defaultDurationMinutes }),
      ...(settings.storeTimeZone === undefined ? {} : { store_time_zone: settings.storeTimeZone }),
      ...(settings.employeeBookingEnabled === undefined ? {} : { employee_booking_enabled: settings.employeeBookingEnabled }),
      ...(settings.reminderMode === undefined ? {} : { reminder_mode: settings.reminderMode }),
      // updated_at is maintained by the database
    }
  }

  private parseAppointmentRequest(raw: Record<string, unknown>, storeIdFallback: string): CloudAppointmentRequest {
    return {
      id: jsonString(raw, 'id'),
      storeId: jsonString(raw, 'store_id', storeIdFallback),
      clientId: jsonString(raw, 'client_id'),
      customerName: jsonString(raw, 'customer_name'),
      customerContact: jsonString(raw, 'customer_contact'),
      serviceTitle: jsonString(raw, 'service_title'),
      preferredDate: jsonString(raw, 'preferred_date'),
      preferredTime: jsonString(raw, 'preferred_time'),
      ...(raw.booking_start_local === undefined ? {} : { bookingStartLocal: jsonNullableString(raw, 'booking_start_local') }),
      ...(raw.booking_end_local === undefined ? {} : { bookingEndLocal: jsonNullableString(raw, 'booking_end_local') }),
      ...(raw.booking_duration_minutes === undefined ? {} : { bookingDurationMinutes: jsonNumber(raw, 'booking_duration_minutes', 30) }),
      ...(raw.employee_id === undefined ? {} : { employeeId: jsonNullableString(raw, 'employee_id') }),
      ...(raw.employee_name === undefined ? {} : { employeeName: jsonNullableString(raw, 'employee_name') }),
      ...(raw.booking_time_zone === undefined ? {} : { bookingTimeZone: jsonNullableString(raw, 'booking_time_zone') }),
      updatedAt: jsonNullableString(raw, 'updated_at'),
      note: jsonString(raw, 'note'),
      sourceDishId: jsonNullableString(raw, 'source_dish_id'),
      sourcePriceSnapshot: jsonNullableString(raw, 'source_price_snapshot'),
      sourceImageUrlSnapshot: jsonNullableString(raw, 'source_image_url_snapshot'),
      sourceCategorySnapshot: jsonNullableString(raw, 'source_category_snapshot'),
      sourceRecommendedSnapshot: Boolean(raw.source_recommended_snapshot),
      status: jsonString(raw, 'status', 'Pending'),
      cancelledBy: jsonNullableString(raw, 'cancelled_by'),
      cancelledAt: parseIsoMillis(raw.cancelled_at),
      createdAt: parseIsoMillis(raw.created_at)
    }
  }

  private appointmentRequestPayload(input: {
    storeId: string
    clientId: string
    customerName: string
    customerContact: string
    serviceTitle: string
    preferredDate: string
    preferredTime: string
    note?: string | null
    sourceDishId?: string | null
    sourcePriceSnapshot?: string | null
    sourceImageUrlSnapshot?: string | null
    sourceCategorySnapshot?: string | null
    sourceRecommendedSnapshot?: boolean | null
    status?: string | null
  }): Record<string, ShowcaseRepositoryJson> {
    return {
      store_id: input.storeId,
      client_id: String(input.clientId || '').trim(),
      customer_name: String(input.customerName || ''),
      customer_contact: String(input.customerContact || ''),
      service_title: String(input.serviceTitle || ''),
      preferred_date: String(input.preferredDate || ''),
      preferred_time: String(input.preferredTime || ''),
      note: String(input.note || ''),
      source_dish_id: input.sourceDishId ? String(input.sourceDishId) : null,
      source_price_snapshot: input.sourcePriceSnapshot ? String(input.sourcePriceSnapshot) : null,
      source_image_url_snapshot: input.sourceImageUrlSnapshot ? String(input.sourceImageUrlSnapshot) : null,
      source_category_snapshot: input.sourceCategorySnapshot ? String(input.sourceCategorySnapshot) : null,
      source_recommended_snapshot: Boolean(input.sourceRecommendedSnapshot),
      status: String(input.status || 'pending').trim().toLowerCase()
    }
  }

  async fetchBookingAvailability(storeIdInput: string, dishId: string): Promise<CloudBookingAvailability | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!dishId) return null

    return this.context.executeOnce('fetchBookingAvailability', async () => {
      const [code, body] = await this.context.httpPost(
        this.context.restUrl('rpc/ndjc_booking_slots'),
        { p_store_id: storeId, p_dish_id: dishId }, null, storeId
      )
      if (code < 200 || code > 299) return null
      return this.parseBookingAvailability(body)
    }, null)
  }

  async saveBookingChanges(input: {
    storeId: string; bookingId: string; employeeId: string | null; status: string; updatedAt: string
    schedule?: { date: string; time: string }
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    if (!input.bookingId || !input.updatedAt ||
        !['pending', 'confirmed', 'cancelled', 'completed', 'no_show'].includes(input.status) ||
        (input.schedule && (!/^\d{4}-\d{2}-\d{2}$/.test(input.schedule.date) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.schedule.time)))) return false
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_save_booking_changes'),
      JSON.stringify({ p_store_id: storeId, p_booking_id: input.bookingId, p_employee_id: input.employeeId,
        p_status: input.status, p_expected_updated_at: input.updatedAt,
        ...(input.schedule ? { p_preferred_date: input.schedule.date, p_preferred_time: input.schedule.time } : {}) }), 'return=representation', storeId)
    this.context.recordUpsertResult(code, body)
    if (code < 200 || code >= 300) return false
    const row = this.context.parseFirstObject(body)
    if (String(row?.id || '') !== input.bookingId || String(row?.status || '') !== input.status ||
        (input.employeeId && row?.employee_id !== input.employeeId) ||
        (input.schedule && (row?.preferred_date !== input.schedule.date || row?.preferred_time !== input.schedule.time))) {
      this.context.recordUpsertResult(409, 'Booking changed or is no longer available.')
      return false
    }
    return true
  }

  async assignBookingEmployee(storeIdInput: string, bookingId: string, employeeId: string, updatedAt: string): Promise<boolean> {
    const storeId = this.context.requireStoreId(storeIdInput)
    if (!bookingId || !employeeId || !updatedAt) return false
    const [code, body] = await this.context.httpAuthPost(this.context.restUrl('rpc/ndjc_assign_booking_employee'),
      JSON.stringify({ p_store_id: storeId, p_booking_id: bookingId, p_employee_id: employeeId,
        p_expected_updated_at: updatedAt }), 'return=representation', storeId)
    return code >= 200 && code < 300 && this.context.parseFirstObject(body)?.employee_id === employeeId
  }

  private parseBookingAvailability(body: string | null): CloudBookingAvailability | null {
    const raw = safeParseJsonObject(body)
    if (!raw || typeof raw.time_zone !== 'string' || !raw.time_zone.trim() ||
        normalizeDishBookingDurationMinutes(raw.duration_minutes) === null || !Array.isArray(raw.days)) return null
    const days: CloudBookingAvailability['days'] = []
    for (const day of raw.days) {
      if (!day || typeof day !== 'object' || typeof day.date !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || typeof day.available !== 'boolean' ||
          typeof day.reason !== 'string' || !Array.isArray(day.times)) return null
      const times: CloudBookingAvailability['days'][number]['times'] = []
      for (const slot of day.times) {
        if (!slot || typeof slot !== 'object' || typeof slot.time !== 'string' ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time) || typeof slot.available !== 'boolean') return null
        times.push({ time: slot.time, available: slot.available })
      }
      days.push({ date: day.date, available: day.available, reason: day.reason, times })
    }
    return { timeZone: raw.time_zone, durationMinutes: Number(raw.duration_minutes), days }
  }

  async fetchRescheduleSlots(input: {
    storeId: string; bookingId: string; employeeId?: string | null
  }): Promise<CloudBookingAvailability | null> {
    const storeId = this.context.requireStoreId(input.storeId)
    if (!input.bookingId) return null
    const url = this.context.restUrl('rpc/ndjc_reschedule_slots')
    const payload = { p_store_id: storeId, p_booking_id: input.bookingId,
      ...(input.employeeId ? { p_employee_id: input.employeeId } : {}) }
    const [code, body] = await this.context.httpAuthPost(url, payload, null, storeId)
    return code >= 200 && code < 300 ? this.parseBookingAvailability(body) : null
  }

  async rescheduleBooking(input: {
    storeId: string; bookingId: string
    date: string; time: string; expectedUpdatedAt: string
  }): Promise<'success' | 'conflict' | 'stale' | 'failed'> {
    const storeId = this.context.requireStoreId(input.storeId)
    if (!input.bookingId || !input.expectedUpdatedAt ||
        !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) return 'failed'
    const url = this.context.restUrl('rpc/ndjc_reschedule_booking')
    const payload = { p_store_id: storeId, p_booking_id: input.bookingId, p_date: input.date,
      p_time: input.time, p_expected_updated_at: input.expectedUpdatedAt }
    const [code, body] = await this.context.httpAuthPost(url, payload, 'return=representation', storeId)
    this.context.recordUpsertResult(code, body)
    if (code >= 200 && code < 300) {
      const row = this.context.parseFirstObject(body)
      return row?.id === input.bookingId && row.preferred_date === input.date && row.preferred_time === input.time
        ? 'success' : 'failed'
    }
    const error = safeParseJsonObject(body)
    return error?.code === '23P01' ? 'conflict' : error?.code === '40001' ? 'stale' : 'failed'
  }

  async fetchAppointmentSettings(storeIdInput?: string | null): Promise<CloudAppointmentSettings | null> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const query = [
      'select=*',
      `store_id=${this.context.encodeEq(storeId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.appointmentSettingsTable(), query)

    return this.context.executeOnce('fetchAppointmentSettings', async () => {
      const [code, body] = await this.context.httpGet(url, storeId)
      if (code < 200 || code > 299) return null

      const row = this.context.parseFirstObject(body)
      if (!row) return null

      return this.parseAppointmentSettings(row, storeId)
    }, null)
  }

  async upsertAppointmentSettings(settingsInput: CloudAppointmentSettings): Promise<boolean> {
    const storeId = this.context.requireStoreId(settingsInput.storeId)
    const settings: CloudAppointmentSettings = {
      ...settingsInput,
      storeId
    }

    const url = this.context.restUrl(this.context.appointmentSettingsTable())
    const payload = this.appointmentSettingsPayload(settings)
    const [code, body] = settings.version
      ? await this.context.httpAuthPatch(url + '?store_id=' + this.context.encodeEq(storeId) +
          '&updated_at=' + this.context.encodeEq(settings.version), payload, 'return=representation', storeId)
      : await this.context.httpAuthPost(url, payload, 'return=representation', storeId)
    if (code === 409 || (code >= 200 && code < 300 && !this.context.parseObjectArray(body).length)) {
      throw new Error('Booking settings changed on another device. Refresh and review your changes.')
    }
    if (code >= 200 && code < 300) {
      const row = this.context.parseFirstObject(body)
      if (row) settingsInput.version = jsonNullableString(row, 'updated_at')
    }

    this.context.recordUpsertResult(code, body)

    return code >= 200 && code <= 299
  }

  async submitAppointmentRequest(input: {
    requestId: string
    storeId?: string | null
    clientId: string
    customerName: string
    customerContact: string
    serviceTitle: string
    preferredDate: string
    preferredTime: string
    note?: string | null
    sourceDishId?: string | null
    sourcePriceSnapshot?: string | null
    sourceImageUrlSnapshot?: string | null
    sourceCategorySnapshot?: string | null
    sourceRecommendedSnapshot?: boolean | null
  }): Promise<CloudAppointmentRequest | null> {
    const storeId = this.context.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()

    if (!clientId || !input.requestId) return null

    const payload = this.appointmentRequestPayload({
      storeId,
      clientId,
      customerName: input.customerName,
      customerContact: input.customerContact,
      serviceTitle: input.serviceTitle,
      preferredDate: input.preferredDate,
      preferredTime: input.preferredTime,
      note: input.note || '',
      sourceDishId: input.sourceDishId || null,
      sourcePriceSnapshot: input.sourcePriceSnapshot || null,
      sourceImageUrlSnapshot: input.sourceImageUrlSnapshot || null,
      sourceCategorySnapshot: input.sourceCategorySnapshot || null,
      sourceRecommendedSnapshot: Boolean(input.sourceRecommendedSnapshot),
      status: 'pending'
    })

    const url = this.context.restUrl('rpc/ndjc_submit_booking')
    const [code, body] = await this.context.httpPost(
      url,
      { p_request_id: input.requestId, p_payload: payload },
      'return=representation',
      storeId,
      clientId
    )

    this.context.recordUpsertResult(code, body)

    if (code < 200 || code > 299) return null

    const row = this.context.parseFirstObject(body)
    if (!row) return null

    return this.parseAppointmentRequest(row, storeId)
  }

  async fetchAppointmentRequests(input: {
    storeId?: string | null
    clientId?: string | null
    status?: string | null
    cancelledBy?: string | null
    cancelledByNot?: string | null
    merchant?: boolean
    preferredDate?: string | null
    preferredDateGte?: string | null
    preferredDateLt?: string | null
    serviceTitle?: string | null
    employee?: string | null
    limit?: number
    offset?: number
    orderedForList?: boolean
    onPageReady?: (rows: CloudAppointmentRequest[]) => void
  } = {}): Promise<CloudAppointmentRequest[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const status = String(input.status || '').trim()
    const cancelledBy = String(input.cancelledBy || '').trim()
    const cancelledByNot = String(input.cancelledByNot || '').trim()
    const merchant = Boolean(input.merchant)
    const preferredDate = String(input.preferredDate || '').trim()
    const preferredDateGte = String(input.preferredDateGte || '').trim()
    const preferredDateLt = String(input.preferredDateLt || '').trim()
    const serviceTitle = String(input.serviceTitle || '').trim()
    const defaultLimit = merchant
      ? SHOWCASE_PAGE_SIZE.merchantAppointments
      : SHOWCASE_PAGE_SIZE.clientAppointments
    const limit = Math.max(1, Math.min(Number(input.limit || defaultLimit), 200))
    const offset = Math.max(0, Number(input.offset || 0))

    if (input.orderedForList) {
      const historyOrder = merchant
        ? ['cancelled', 'completed', 'no_show'].includes(status)
        : Boolean(preferredDateLt)
      const employee = merchant && input.employee && input.employee !== 'all' ? input.employee : null
      const payload = {
        p_store_id: storeId, ...(merchant ? {} : { p_client_id: clientId || null, p_merchant: false }),
        p_status: status || null, p_cancelled_by: cancelledBy || null, p_cancelled_by_not: cancelledByNot || null,
        p_date: preferredDate || null, p_date_gte: preferredDateGte || null, p_date_lt: preferredDateLt || null,
        p_service: serviceTitle || null, p_history_order: historyOrder, p_limit: limit, p_offset: offset,
        ...(employee ? { p_employee: employee } : {})
      }
      const url = this.context.restUrl(employee ? 'rpc/ndjc_merchant_appointment_employee_page' :
        merchant ? 'rpc/ndjc_merchant_appointment_list_page' : 'rpc/ndjc_appointment_list_page')
      const [code, body] = merchant
        ? await this.context.httpAuthPost(url, payload, 'return=representation', storeId)
        : await this.context.httpPost(url, payload, 'return=representation', storeId, clientId)
      if (code < 200 || code > 299 || body == null) throw new Error('Unable to refresh appointments. Please retry.')
      const rows = this.context.parseObjectArray(body).map(row => this.parseAppointmentRequest(row, storeId))
      input.onPageReady?.(rows.map(row => ({ ...row, depositStatusUnavailable: true })))
      return this.attachDepositSummaries(rows, storeId, merchant, clientId)
    }

    const query = [
      'select=id,store_id,client_id,customer_name,customer_contact,service_title,preferred_date,preferred_time,note,source_dish_id,source_price_snapshot,source_image_url_snapshot,source_category_snapshot,source_recommended_snapshot,status,cancelled_by,cancelled_at,created_at,booking_start_local,booking_end_local,booking_duration_minutes,booking_time_zone,employee_id,updated_at',
      `store_id=${this.context.encodeEq(storeId)}`,
      clientId ? `client_id=${this.context.encodeEq(clientId)}` : '',
      status ? `status=${this.context.encodeEq(status)}` : '',
      cancelledBy ? `cancelled_by=${this.context.encodeEq(cancelledBy)}` : '',
      cancelledByNot ? `or=${this.context.urlEncode(`(cancelled_by.is.null,cancelled_by.neq.${cancelledByNot})`)}` : '',
      preferredDate ? `preferred_date=${this.context.encodeEq(preferredDate)}` : '',
      preferredDateGte ? `preferred_date=gte.${this.context.urlEncode(preferredDateGte)}` : '',
      preferredDateLt ? `preferred_date=lt.${this.context.urlEncode(preferredDateLt)}` : '',
      serviceTitle ? `service_title=${this.context.encodeEq(serviceTitle)}` : '',
      'order=created_at.desc',
      `limit=${limit}`,
      `offset=${offset}`
    ].filter(Boolean).join('&')

    const url = this.context.buildSelectUrl(this.context.appointmentRequestsTable(), query)

    const [code, body] = merchant
      ? await this.context.httpAuthGet(url, storeId)
      : await this.context.httpGet(url, storeId, clientId || null)
    if (code < 200 || code > 299 || body == null) throw new Error('Unable to refresh appointments. Please retry.')
    const rows = this.context.parseObjectArray(body).map(row => this.parseAppointmentRequest(row, storeId))
    return this.attachDepositSummaries(rows, storeId, merchant, clientId)
  }

  async fetchMerchantCalendarRequests(storeIdInput: string, startDate: string, endDate: string): Promise<CloudAppointmentRequest[]> {
    const storeId = this.context.requireStoreId(storeIdInput)
    const dateValue = (date: string) => {
      const value = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + 'T00:00:00Z') : NaN
      return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === date ? value : NaN
    }
    const span = dateValue(endDate) - dateValue(startDate)
    if (!Number.isFinite(span) || span <= 0 || span > 8 * 86_400_000) throw new Error('Invalid calendar range.')

    const select = 'id,store_id,client_id,customer_name,customer_contact,service_title,preferred_date,preferred_time,note,source_dish_id,source_price_snapshot,source_image_url_snapshot,source_category_snapshot,source_recommended_snapshot,status,cancelled_by,cancelled_at,created_at,booking_start_local,booking_end_local,booking_duration_minutes,booking_time_zone,employee_id,updated_at'
    const rows: CloudAppointmentRequest[] = []
    const seen = new Set<string>()
    for (let offset = 0; offset < 10000;) {
      const query = [
        `select=${select}`,
        `store_id=${this.context.encodeEq(storeId)}`,
        `preferred_date=gte.${this.context.urlEncode(startDate)}`,
        `preferred_date=lt.${this.context.urlEncode(endDate)}`,
        'order=preferred_date.asc,preferred_time.asc,id.asc',
        'limit=200',
        `offset=${offset}`
      ].join('&')
      const url = this.context.buildSelectUrl(this.context.appointmentRequestsTable(), query)
      const [code, body] = await this.context.httpAuthGet(url, storeId)
      if (code < 200 || code > 299 || !body) throw new Error('Unable to load booking calendar.')
      let page: unknown
      try { page = JSON.parse(body) } catch { throw new Error('Invalid calendar response.') }
      if (!Array.isArray(page) || page.some(row => !row || typeof row !== 'object' || !row.id)) {
        throw new Error('Invalid calendar response.')
      }
      if (!page.length) return this.attachDepositSummaries(rows, storeId, true)
      for (const raw of page as Record<string, unknown>[]) {
        const row = this.parseAppointmentRequest(raw, storeId)
        // Legacy rows may have no duration. Calendar must not invent a time block.
        if (raw.booking_duration_minutes == null) delete row.bookingDurationMinutes
        if (seen.has(row.id)) throw new Error('Calendar changed while loading. Please retry.')
        seen.add(row.id)
        rows.push(row)
      }
      offset += page.length
    }
    throw new Error('Calendar contains too many bookings. Select a shorter date range.')
  }

  async fetchAppointmentCalendarDates(input: BookingCalendarDateQuery): Promise<string[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    if (!input.merchant && !input.clientId?.trim()) throw new Error('Customer identity is required.')
    const payload = {
      p_store_id: storeId, p_client_id: input.merchant ? null : input.clientId || null,
      p_merchant: input.merchant, p_status: input.status || null,
      p_cancelled_by: input.cancelledBy || null, p_cancelled_by_not: input.cancelledByNot || null,
      p_service: input.serviceTitle || null, p_employee: input.merchant ? input.employee || null : null,
      ...(input.calendarOnly ? { p_calendar_only: true } : {})
    }
    const url = this.context.restUrl(input.calendarOnly ? 'rpc/ndjc_appointment_calendar_dates_v2' : 'rpc/ndjc_appointment_calendar_dates')
    const [code, body] = input.merchant
      ? await this.context.httpAuthPost(url, payload, null, storeId)
      : await this.context.httpPost(url, payload, null, storeId, input.clientId)
    if (code < 200 || code >= 300 || !body) throw new Error('Unable to load booking dates. Please retry.')
    const result = safeParseJsonObject(body)
    if (!result || !Array.isArray(result.dates) ||
      !result.dates.every((date): date is string => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))) {
      throw new Error('Invalid booking dates response.')
    }
    return result.dates
  }

  async fetchAppointmentFilterRows(input: {
    storeId?: string | null
    clientId?: string | null
    merchant?: boolean
    limit?: number
  } = {}): Promise<CloudAppointmentFilterRow[]> {
    const storeId = this.context.requireStoreId(input.storeId)
    const clientId = String(input.clientId || '').trim()
    const merchant = Boolean(input.merchant)

    if (!merchant && !clientId) return []

    const pageSize = Math.max(1, Math.min(Number(input.limit || 200), 200))
    const result: CloudAppointmentFilterRow[] = []
    let offset = 0
    while (true) {
      const url = this.context.restUrl('rpc/ndjc_appointment_filter_options')
      const payload = { p_store_id: storeId, p_client_id: merchant ? null : clientId, p_merchant: merchant,
        p_limit: pageSize, p_offset: offset }
      const [code, body] = merchant
        ? await this.context.httpAuthPost(url, payload, 'return=representation', storeId)
        : await this.context.httpPost(url, payload, 'return=representation', storeId, clientId)
      if (code < 200 || code > 299 || body == null) throw new Error('Unable to load appointment filters. Please retry.')
      const rows = this.context.parseObjectArray(body)
      if (!rows.length) break
      rows.forEach(row => result.push({
        preferredDate: jsonString(row, 'preferred_date'), serviceTitle: jsonString(row, 'service_title'),
        status: jsonString(row, 'status', 'pending'), cancelledBy: jsonNullableString(row, 'cancelled_by')
      }))
      offset += rows.length
    }
    return result
  }

  async fetchAppointmentRequestsForMerchant(storeIdInput?: string | null): Promise<CloudAppointmentRequest[]> {
    return this.fetchAppointmentRequests({
      storeId: storeIdInput,
      merchant: true,
      orderedForList: true,
      limit: SHOWCASE_PAGE_SIZE.merchantAppointments,
      offset: 0
    })
  }

  async fetchAppointmentRequestsForClient(
    storeIdInput: string | null | undefined,
    clientIdInput: string
  ): Promise<CloudAppointmentRequest[]> {
    const clientId = String(clientIdInput || '').trim()
    if (!clientId) return []

    return this.fetchAppointmentRequests({
      storeId: storeIdInput,
      clientId,
      merchant: false,
      limit: SHOWCASE_PAGE_SIZE.clientAppointments,
      offset: 0
    })
  }

  async updateAppointmentStatus(input: {
    storeId?: string | null
    appointmentId: string
    status: string
    expectedStatus?: string
    expectedUpdatedAt?: string | null
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const appointmentId = String(input.appointmentId || '').trim()
    const status = String(input.status || '').trim().toLowerCase()

    if (!appointmentId || !status) return false

    const allowedStatuses = ['pending', 'confirmed', 'cancelled', 'completed', 'no_show']

    if (!allowedStatuses.includes(status)) return false

    const query = [
      `id=${this.context.encodeEq(appointmentId)}`,
      `store_id=${this.context.encodeEq(storeId)}`,
      ...(input.expectedStatus ? [`status=${this.context.encodeEq(input.expectedStatus)}`] : []),
      ...(input.expectedUpdatedAt ? [`updated_at=${this.context.encodeEq(input.expectedUpdatedAt)}`] : [])
    ].join('&')

    const nowIso = new Date().toISOString()
    const payload: Record<string, ShowcaseRepositoryJson> = {
      status,
      cancelled_by: status === 'cancelled' ? 'merchant' : null,
      cancelled_at: status === 'cancelled' ? nowIso : null
    }

    const url = this.context.restUrl(`${this.context.appointmentRequestsTable()}?${query}`)
    const [code, body] = await this.context.httpAuthPatch(url, payload, 'return=representation', storeId)

    this.context.recordUpsertResult(code, body)

    if (code < 200 || code > 299) return false
    const row = this.context.parseFirstObject(body)
    if (String(row?.id || '') !== appointmentId || String(row?.status || '').toLowerCase() !== status) {
      this.context.recordUpsertResult(409, 'Booking changed or is no longer available.')
      return false
    }
    return true
  }

  async cancelAppointmentByCustomer(input: {
    storeId?: string | null
    appointmentId: string
    clientId: string
    expectedUpdatedAt?: string | null
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const appointmentId = String(input.appointmentId || '').trim()
    const clientId = String(input.clientId || '').trim()

    if (!appointmentId || !clientId) return false

    const query = [
      `id=${this.context.encodeEq(appointmentId)}`,
      `store_id=${this.context.encodeEq(storeId)}`,
      `client_id=${this.context.encodeEq(clientId)}`,
      'status=in.(pending,confirmed)',
      ...(input.expectedUpdatedAt ? [`updated_at=${this.context.encodeEq(input.expectedUpdatedAt)}`] : [])
    ].join('&')

    const url = this.context.restUrl(`${this.context.appointmentRequestsTable()}?${query}`)
    const [code, body] = await this.context.httpPatch(url, {
      status: 'cancelled',
      cancelled_by: 'customer',
      cancelled_at: new Date().toISOString()
    }, 'return=representation', storeId, clientId)

    this.context.recordUpsertResult(code, body)

    if (code < 200 || code > 299) return false

    const updatedRow = this.context.parseFirstObject(body)
    const updatedId = String(updatedRow?.id || '').trim()
    const updatedStatus = String(updatedRow?.status || '').trim().toLowerCase()
    const updatedCancelledBy = String(updatedRow?.cancelled_by || '').trim().toLowerCase()

    const changed = updatedId === appointmentId &&
      updatedStatus === 'cancelled' &&
      updatedCancelledBy === 'customer'
    if (!changed) this.context.recordUpsertResult(409, 'Booking changed or is no longer cancellable.')
    return changed
  }
}
