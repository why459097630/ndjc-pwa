'use client'

import type { ShowcaseEmployee } from '../../../contracts/showcase-ui/employees'
import { canAssignEmployeeToService } from '../../../features/feature-showcase-web/employees/showcaseEmployeeServiceDomain'

import {
  AppointmentFilterRow,
  isAppointmentCancelledByCustomer,
  appointmentStatusDisplayLabel,
  AppointmentCatalogItemCard,
  CustomerBookingDetailInfoLine
} from '../common/showcaseBooking'
import React from 'react'
import { ShowcaseRescheduleDialog } from './showcaseRescheduleDialog'
import { ShowcaseBookingCalendar, type BookingCalendarMode } from './showcaseBookingCalendar'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointmentCard
} from '@/contracts/showcase-ui'
import {
  NDJC_GLOBAL_UI_TOKENS,
  APK_FILTER_UI,
  APK_EDIT_ITEM_UI,
  appointmentDetailTimeText,
  appointmentListTimeText,
  APK_SHELL_UI,
  APK_PAGE_SHELL_UI,
  NdjcChatBubbleIcon,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcUnifiedBackground,
  NdjcPillButton,
  NdjcPillBadge,
  NdjcControlPillButton,
  NdjcFilterIconButton,
  NdjcToggleRow,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  NdjcSnackbarHost,
  NdjcFilterBottomSheet,
  NdjcAdminPullRefreshContainer,
  normalizeAppointmentTimeText,
  splitAppointmentAvailableHours,
  appointmentTimeOptions,
  appointmentFilterDateLabel,
  appointmentHistoryDateLabel,
  AppointmentHistoryDatePickerSheet,
  AppointmentContactCopyLine,
  EditItemSectionTitle,
  EditItemSectionCard
} from '../showcaseCommonComponents'

function AppointmentDetailsBottomSheet({
  item,
  onClose,
  onOpenProduct,
  adminActions,
  statusSubmittingId = null,
  assignment
}: {
  item: ShowcaseAppointmentCard | null
  onClose: () => void
  onOpenProduct?: (dishId: string) => void
  adminActions?: Pick<ShowcaseAdminAppointmentsActions, 'onCopy' | 'onPending' | 'onConfirm' | 'onComplete' | 'onCancel' | 'onNoShow' | 'onContactCustomer' | 'onStartReschedule'>
  statusSubmittingId?: string | null
  assignment?: { employees: ShowcaseEmployee[]; onAssign: (id: string, employeeId: string, updatedAt: string) => Promise<boolean> }
}) {
  const [draftStatus, setDraftStatus] = React.useState(item?.statusLabel || 'Pending')

  React.useEffect(() => {
    setDraftStatus(item?.statusLabel || 'Pending')
  }, [item?.id, item?.statusLabel])

  if (!item) return null

  const sourceDishId = item.sourceDishId?.trim() || ''
  const canOpenProduct = Boolean(item.itemAvailable && sourceDishId && onOpenProduct)
  const statusSubmitting = Boolean(adminActions && statusSubmittingId === item.id)
  const customerCancelledLock = Boolean(adminActions && isAppointmentCancelledByCustomer(item))
  const statusActionDisabled = statusSubmitting || customerCancelledLock
  const displayStatusLabel = appointmentStatusDisplayLabel(item)
  const appointmentDetailInnerPaddingX = Math.max(
    0,
    APK_EDIT_ITEM_UI.screenPadding - APK_FILTER_UI.sheetContentPaddingX
  )
  const appointmentDetailProductCardPaddingX = Math.max(
    0,
    25 - APK_FILTER_UI.sheetContentPaddingX
  )
  const appointmentDetailTitlePaddingX = APK_EDIT_ITEM_UI.screenPadding

  return (
    <NdjcFilterBottomSheet
      open={Boolean(item)}
      title={adminActions ? 'Appointment details' : 'Booking details'}
      clearText=""
      applyText="Done"
      showPriceFields={false}
      showHeaderAction={false}
      showHeaderDivider={false}
      headerPaddingX={appointmentDetailTitlePaddingX}
      showApplyButton={false}
      onClose={onClose}
      onClear={onClose}
      onApply={onClose}
    >
      <section
        className="ndjc-appointment-detail-content"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          display: 'grid',
          gap: APK_EDIT_ITEM_UI.sectionCardGap
        }}
      >
        <section
          className="ndjc-appointment-detail-product-wrap"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            paddingLeft: appointmentDetailProductCardPaddingX,
            paddingRight: appointmentDetailProductCardPaddingX
          }}
        >
          <AppointmentCatalogItemCard
            title={item.serviceTitle || 'General appointment'}
            imageUrl={item.imageUrl}
            priceTextValue={item.priceText}
            originalPriceTextValue={item.originalPriceText}
            discountPriceTextValue={item.discountPriceText}
            categoryText={null}
            isRecommended={item.isRecommended}
            showRecommendedBadge
            itemAvailable={item.itemAvailable && Boolean(sourceDishId)}
            allowClickWhenUnavailable={false}
            onOpen={canOpenProduct
              ? () => {
                  onClose()
                  onOpenProduct?.(sourceDishId)
                }
              : undefined}
          />
        </section>

        <EditItemSectionCard className="ndjc-appointment-detail-info-card">
          <section
            className="ndjc-appointment-detail-info-inner"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              paddingLeft: appointmentDetailInnerPaddingX,
              paddingRight: appointmentDetailInnerPaddingX,
              display: 'grid',
              gap: APK_EDIT_ITEM_UI.sectionCardGap
            }}
          >
            <EditItemSectionTitle
              title={adminActions ? 'Appointment info' : 'Booking info'}
              subtitle={adminActions
                ? 'Review the customer appointment details.'
                : 'Review your appointment details.'}
            />

            <section
              className="ndjc-appointment-detail-info-list"
              style={{
                width: '100%',
                display: 'grid',
                gap: APK_EDIT_ITEM_UI.fieldGap
              }}
            >
              <CustomerBookingDetailInfoLine
                label="Status"
                valueNode={(
                  <NdjcPillBadge selected>
                    {displayStatusLabel}
                  </NdjcPillBadge>
                )}
              />

              <CustomerBookingDetailInfoLine
                label="Time"
                value={item.timeRangeText || appointmentDetailTimeText(item.preferredDate, item.preferredTime)}
              />

              {item.createdAtText ? (
                <CustomerBookingDetailInfoLine
                  label="Requested"
                  value={item.createdAtText}
                  maxLines={2}
                />
              ) : null}

              <CustomerBookingDetailInfoLine
                label="Customer"
                value={item.customerName || 'Customer'}
              />

              {item.customerContact ? (
                <AppointmentContactCopyLine
                  label="Contact"
                  value={item.customerContact}
                  onCopy={adminActions?.onCopy}
                />
              ) : (
                <CustomerBookingDetailInfoLine
                  label="Contact"
                  value="No contact provided"
                />
              )}

              {item.note ? (
                <CustomerBookingDetailInfoLine
                  label="Note"
                  value={item.note}
                  maxLines={null}
                />
              ) : null}
            </section>
          </section>
        </EditItemSectionCard>

        {adminActions ? (
          <EditItemSectionCard className="ndjc-appointment-detail-action-card">
            <section
              className="ndjc-appointment-detail-action-inner"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                paddingLeft: appointmentDetailInnerPaddingX,
                paddingRight: appointmentDetailInnerPaddingX,
                display: 'grid',
                gap: APK_EDIT_ITEM_UI.sectionCardGap
              }}
            >
              {assignment && <BookingEmployeeAssignment item={item} employees={assignment.employees}
                onAssign={assignment.onAssign} />}
              {item.canReschedule ? (
                <NdjcControlPillButton active tone="adminAction" fullWidth disabled={statusSubmitting}
                  onClick={() => { adminActions.onStartReschedule(item.id); onClose() }}>
                  Reschedule booking
                </NdjcControlPillButton>
              ) : null}
              <EditItemSectionTitle
                title="Appointment status"
                subtitle="The number on Admin Appointments shows Pending bookings. Change a Pending booking to another status to clear it."
              />

              <section
                style={{
                  width: '100%',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                {['Pending', 'Confirmed', 'Cancelled', 'Completed', 'No-show'].map(status => (
                  <NdjcPillButton
                    key={status}
                    selected={draftStatus === status}
                    disabled={statusActionDisabled}
                    onClick={() => {
                      if (statusActionDisabled) return
                      setDraftStatus(status)
                    }}
                  >
                    {status}
                  </NdjcPillButton>
                ))}
              </section>

              {customerCancelledLock ? (
                <section
                  style={{
                    width: '100%',
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
                    boxSizing: 'border-box',
                    color: APK_EDIT_ITEM_UI.body70,
                    background: APK_EDIT_ITEM_UI.fieldBackground,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  This booking was cancelled by the customer and can no longer be changed.
                </section>
              ) : null}

              <NdjcControlPillButton
                disabled={statusActionDisabled}
                active={!statusActionDisabled}
                tone="adminAction"
                fullWidth
                onClick={() => {
                  if (statusActionDisabled) return

                  let actionResult: void | Promise<void | boolean> | null = null

                  if (draftStatus === 'Pending') actionResult = adminActions.onPending(item.id)
                  if (draftStatus === 'Confirmed') actionResult = adminActions.onConfirm(item.id)
                  if (draftStatus === 'Cancelled') actionResult = adminActions.onCancel(item.id)
                  if (draftStatus === 'Completed') actionResult = adminActions.onComplete(item.id)
                  if (draftStatus === 'No-show') actionResult = adminActions.onNoShow(item.id)

                  void Promise.resolve(actionResult).then(result => {
                    if (result !== false) onClose()
                  })
                }}
              >
                {statusSubmitting ? 'Saving...' : 'Save status'}
              </NdjcControlPillButton>
            </section>
          </EditItemSectionCard>
        ) : null}
      </section>
    </NdjcFilterBottomSheet>
  )
}

function BookingEmployeeAssignment({ item, employees, onAssign }: {
  item: ShowcaseAppointmentCard
  employees: ShowcaseEmployee[]
  onAssign?: (id: string, employeeId: string, updatedAt: string) => Promise<boolean>
}) {
  const [selected, setSelected] = React.useState(item.employeeId || '')
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => {
    setSelected(item.employeeId || '')
    setMessage('')
  }, [item.id, item.employeeId, item.sourceDishId])
  const current = employees.find(e => e.id === item.employeeId)
  const eligible = employees.filter(e => canAssignEmployeeToService(e, item.sourceDishId))
  const selectedEligible = eligible.some(e => e.id === selected) ? selected : ''
  async function assign() {
    if (!onAssign || !item.updatedAt || !selectedEligible || busy) return
    setBusy(true)
    try {
      setMessage(await onAssign(item.id, selectedEligible, item.updatedAt)
        ? 'Employee assigned.' : 'Unable to assign. Refresh and check availability.')
    } catch { setMessage('Unable to assign employee.') }
    finally { setBusy(false) }
  }
  return <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 12px' }}>
    <span>{current?.name || (item.employeeId ? 'Employee unavailable' : 'Unassigned')}</span>
    {item.canReschedule && onAssign && <><select aria-label="Assign employee" value={selectedEligible}
      disabled={busy || !eligible.length} onChange={e => { setSelected(e.target.value); setMessage('') }}>
      <option value="">Select employee</option>
      {eligible.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
    </select>
    <button type="button" disabled={busy || !selectedEligible || selectedEligible === item.employeeId || !item.updatedAt}
      onClick={() => void assign()}>Assign</button></>}
    {item.canReschedule && onAssign && !eligible.length && <span>No eligible employees for this service.</span>}
    {message && <span role="status">{message}</span>}
  </div>
}

export function ShowcaseAdminAppointmentManager({
  state,
  actions
}: {
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
}) {
  const [calendarMode, setCalendarMode] = React.useState<BookingCalendarMode>('list')
  const listScrollRef = React.useRef<HTMLElement | null>(null)
  React.useEffect(() => {
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0
  }, [calendarMode])
  const [calendarRevision, setCalendarRevision] = React.useState(0)
  const refreshCalendar = React.useCallback(() => setCalendarRevision(n => n + 1), [])
  const wasRescheduling = React.useRef(Boolean(state.reschedule))
  React.useEffect(() => {
    if (wasRescheduling.current && !state.reschedule) refreshCalendar()
    wasRescheduling.current = Boolean(state.reschedule)
  }, [state.reschedule, refreshCalendar])
  const [employees, setEmployees] = React.useState<ShowcaseEmployee[]>([])
  const [employeeLoadError, setEmployeeLoadError] = React.useState(false)
  const management = actions.employeeManagement
  React.useEffect(() => {
    if (!state.employeeBookingEnabled || !management) return
    let active = true
    setEmployeeLoadError(false)
    void management.load().then(rows => { if (active) setEmployees(rows) })
      .catch(() => { if (active) setEmployeeLoadError(true) })
    return () => { active = false }
  }, [state.employeeBookingEnabled, management])
  const [detailsItem, setDetailsItem] = React.useState<ShowcaseAppointmentCard | null>(null)
  const [showBookingSettingsSheet, setShowBookingSettingsSheet] = React.useState(false)
  const [editingAvailableTimeTarget, setEditingAvailableTimeTarget] = React.useState<'start' | 'end' | null>(null)
  const [pendingAvailableTimeValue, setPendingAvailableTimeValue] = React.useState<string | null>(null)
  const [showHistoryDatePicker, setShowHistoryDatePicker] = React.useState(false)
  const [bookingSettingsDraft, setBookingSettingsDraft] = React.useState(() => ({
    enabled: state.enabled,
    bookingWindowDays: state.bookingWindowDays,
    availableHoursText: state.availableHoursText,
    slotIntervalMinutes: state.slotIntervalMinutes,
    closedDays: state.closedDays,
    minimumNotice: state.minimumNotice,
    defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
    storeTimeZone: state.storeTimeZone || 'UTC',
    employeeBookingEnabled: state.employeeBookingEnabled ?? false,
    reminderMode: state.reminderMode ?? 'off'
  }))
  const adminAppointmentsListPaddingX = '25px'
  const adminAppointmentsExpandedHeaderContentHeight = 398
  const adminAppointmentsCollapsedHeaderContentHeight = 298
  const {
    collapsed: adminAppointmentsHeaderCollapsed,
    headerRef,
    headerBottomPadding: adminAppointmentsHeaderBottomPadding,
    headerTotalHeight: adminAppointmentsHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: calendarMode === 'list' ? adminAppointmentsExpandedHeaderContentHeight : undefined,
    collapsedHeaderContentHeight: calendarMode === 'list' ? adminAppointmentsCollapsedHeaderContentHeight : undefined,
    measureKey: [
      calendarMode,
      state.enabled,
      state.bookingWindowDays,
      state.availableHoursText,
      state.slotIntervalMinutes,
      state.defaultDurationMinutes,
      state.storeTimeZone,
      state.reminderMode,
      state.minimumNotice,
      state.closedDays.join(','),
      state.historyDateFilter,
      state.selectedDateFilter,
      state.selectedStatusFilter,
      state.selectedServiceFilter,
      state.dateFilterOptions.join(','),
      state.statusFilterOptions.join(','),
      state.serviceFilterOptions.join(',')
    ].join('|')
  })

  function resetBookingSettingsDraftFromState(): void {
    setBookingSettingsDraft({
      enabled: state.enabled,
      bookingWindowDays: state.bookingWindowDays,
      availableHoursText: state.availableHoursText,
      slotIntervalMinutes: state.slotIntervalMinutes,
      closedDays: state.closedDays,
      minimumNotice: state.minimumNotice,
      defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
      storeTimeZone: state.storeTimeZone || 'UTC',
      employeeBookingEnabled: state.employeeBookingEnabled ?? false,
    reminderMode: state.reminderMode ?? 'off'
    })
  }

  function openBookingSettingsSheet(): void {
    if (state.settingsSubmitting) return
    setBookingSettingsDraft({
      enabled: state.enabled,
      bookingWindowDays: state.bookingWindowDays,
      availableHoursText: state.availableHoursText,
      slotIntervalMinutes: state.slotIntervalMinutes,
      closedDays: state.closedDays,
      minimumNotice: state.minimumNotice,
      defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
      storeTimeZone: state.storeTimeZone || 'UTC',
      employeeBookingEnabled: state.employeeBookingEnabled ?? false,
    reminderMode: state.reminderMode ?? 'off'
    })
    setShowBookingSettingsSheet(true)
  }

  function updateBookingSettingsDraft(
    patch: Partial<typeof bookingSettingsDraft>
  ): void {
    setBookingSettingsDraft(current => ({
      ...current,
      ...patch
    }))
  }

  function toggleBookingClosedDayDraft(day: string): void {
    setBookingSettingsDraft(current => {
      const nextClosedDays = current.closedDays.includes(day)
        ? current.closedDays.filter(item => item !== day)
        : [...current.closedDays, day]

      return {
        ...current,
        closedDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].filter(item => nextClosedDays.includes(item))
      }
    })
  }

  React.useEffect(() => {
    if (showBookingSettingsSheet) return
    resetBookingSettingsDraftFromState()
  }, [
    showBookingSettingsSheet,
    state.enabled,
    state.bookingWindowDays,
    state.availableHoursText,
    state.slotIntervalMinutes,
    state.defaultDurationMinutes,
    state.storeTimeZone,
    state.reminderMode,
    state.minimumNotice,
    state.closedDays.join(',')
  ])

  React.useEffect(() => {
    const targetId = state.focusedAdminAppointmentId?.trim() || ''
    if (!targetId) return

    const targetItem = state.items.find(item => item.id === targetId) || null
    if (!targetItem) return

    setDetailsItem(targetItem)
    actions.onConsumeFocusedAppointment()
  }, [
    state.focusedAdminAppointmentId,
    state.items
  ])

  const bookingSettingsSummary = [
    state.enabled ? 'On' : 'Off',
    `${state.bookingWindowDays} days`,
    state.availableHoursText.replace(' - ', '-'),
    `${state.slotIntervalMinutes} min`,
    state.minimumNotice
  ].filter(Boolean).join(' · ')
  const bookingClosedDaysSummary = state.closedDays.length
    ? `Closed ${state.closedDays.join(', ')}`
    : 'No closed days'
  const [availableHoursStart, availableHoursEnd] = splitAppointmentAvailableHours(bookingSettingsDraft.availableHoursText)
  const bookingSettingsSheetInnerPaddingX = Math.max(
    0,
    APK_EDIT_ITEM_UI.screenPadding - APK_FILTER_UI.sheetContentPaddingX
  )
  const bookingSettingsSheetTitlePaddingX = APK_EDIT_ITEM_UI.screenPadding

  const calendarActions: ShowcaseAdminAppointmentsActions = {
    ...actions,
    onPending: async id => { const result = await actions.onPending(id); if (result !== false) refreshCalendar(); return result },
    onConfirm: async id => { const result = await actions.onConfirm(id); if (result !== false) refreshCalendar(); return result },
    onCancel: async id => { const result = await actions.onCancel(id); if (result !== false) refreshCalendar(); return result },
    onComplete: async id => { const result = await actions.onComplete(id); if (result !== false) refreshCalendar(); return result },
    onNoShow: async id => { const result = await actions.onNoShow(id); if (result !== false) refreshCalendar(); return result }
  }

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-admin-appointments-screen"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <NdjcAdminPullRefreshContainer
          isRefreshing={state.isRefreshing}
          onRefresh={() => { actions.onRefresh(); refreshCalendar() }}
        >
          <section
            ref={listScrollRef}
            className="ndjc-admin-appointments-list-layer"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              width: '100%',
              height: '100%',
              minHeight: 0,
              background: '#e9efed',
              padding: `${listTopPadding}px ${adminAppointmentsListPaddingX} calc(${APK_PAGE_SHELL_UI.screenPadding}px + env(safe-area-inset-bottom))`,
              boxSizing: 'border-box',
              overflowY: 'auto',
              overflowX: 'hidden',
              WebkitOverflowScrolling: 'touch',
              display: 'flex',
              flexDirection: 'column',
              gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
            }}
            onScroll={event => {
              handleCollapseScroll(event)

              if (calendarMode === 'list') ndjcHandleLoadMoreScroll(
                event,
                state.pagination,
                actions.onLoadMore
              )
            }}
          >
            {calendarMode !== 'list' ? (
              actions.onLoadCalendar ? <ShowcaseBookingCalendar mode={calendarMode} onModeChange={setCalendarMode}
                timeZone={state.storeTimeZone} employeeBookingEnabled={state.employeeBookingEnabled}
                availableHours={state.availableHoursText} closedDays={state.closedDays}
                load={actions.onLoadCalendar} onOpen={setDetailsItem} revision={calendarRevision} />
                : <NdjcInlineEmptyState title="Calendar unavailable" message="Refresh and try again." verticalPadding={0} />
            ) : state.items.length ? (
              <section
                className="ndjc-admin-appointments-list-items"
                style={{
                  width: '100%',
                  maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                  margin: '0 auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
                }}
              >
                {state.items.map(item => {
                  const linkedItemAvailable = Boolean(
  item.itemAvailable &&
  item.sourceDishId &&
  item.imageUrl &&
  item.priceText
)

                  return (
                    <div key={item.id}>
                    <AppointmentCatalogItemCard
                      title={item.serviceTitle || 'General appointment'}
                      imageUrl={item.imageUrl}
                      priceTextValue={null}
                      categoryText={null}
                      isRecommended={item.isRecommended}
                      itemAvailable={linkedItemAvailable}
                      allowClickWhenUnavailable
                      onOpen={() => setDetailsItem(item)}
                      middle={
                        <span
                          style={{
                            color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                            fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                            lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {appointmentListTimeText(item.preferredDate, item.preferredTime)}
                        </span>
                      }
                      bottom={
                        <NdjcPillBadge selected>
                          {appointmentStatusDisplayLabel(item)}
                        </NdjcPillBadge>
                      }
                      trailing={
                        linkedItemAvailable ? (
                          <button
                            type="button"
                            aria-label="Chat customer"
                            title="Chat customer"
                            style={{
                              width: 40,
                              height: 40,
                              border: 0,
                              borderRadius: 999,
                              padding: 0,
                              display: 'grid',
                              placeItems: 'center',
                              color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                              background: 'transparent',
                              boxShadow: 'none',
                              cursor: 'pointer'
                            }}
                            onClick={event => {
                              event.stopPropagation()
                              actions.onContactCustomer(item.id)
                            }}
                          >
                            <NdjcChatBubbleIcon />
                          </button>
                        ) : null
                      }
                    />
                    {state.employeeBookingEnabled && <>
                      {employeeLoadError ? <p>Unable to load employees.</p> :
                        <BookingEmployeeAssignment item={item} employees={employees}
                          onAssign={actions.onAssignEmployee} />}
                    </>}
                    </div>
                  )
                })}

                <NdjcPaginationFooter
                  pagination={state.pagination}
                  idleText="Load more"
                  loadingText="Loading more..."
                  endText="No more appointments"
                  onLoadMore={actions.onLoadMore}
                />
              </section>
            ) : (
              <section
                className="ndjc-admin-appointments-empty-wrap"
                style={{
                  width: '100%',
                  height: '100%',
                  minHeight: 0,
                  maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                  margin: '0 auto',
                  display: 'grid',
                  placeItems: 'center',
                  boxSizing: 'border-box'
                }}
              >
                <NdjcInlineEmptyState
                  title="No appointment requests yet"
                  message="New customer requests will appear here after customers submit a booking."
                  verticalPadding={0}
                />
              </section>
            )}
          </section>

          <section
            className="ndjc-admin-appointments-header-wrap"
            style={{
              position: 'absolute',
              zIndex: 3,
              top: 0,
              left: 0,
              right: 0,
              width: '100%',
              height: adminAppointmentsHeaderHeight,
              boxSizing: 'border-box',
              background: APK_SHELL_UI.pageBg,
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
              borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
              boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
              padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${adminAppointmentsHeaderBottomPadding}px`,
              overflow: 'hidden',
              transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
            }}
          >
            <section
              ref={headerRef}
              className="ndjc-admin-appointments-header-column"
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto',
                display: 'flex',
                flexDirection: 'column',
                gap: adminAppointmentsHeaderCollapsed
                  ? 4
                  : APK_EDIT_ITEM_UI.sectionCardGap,
                transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              <section
                className="ndjc-admin-appointments-title-block"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: adminAppointmentsHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint
                }}
              >
                <h1
                  style={{
                    margin: 0,
                    color: NDJC_ADMIN_TOOL_UI.emphasis,
                    fontSize: APK_EDIT_ITEM_UI.titleFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
                    letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
                    textRendering: 'geometricPrecision',
                    transformOrigin: 'left top',
                    transform: adminAppointmentsHeaderCollapsed
                      ? 'translateY(-3px) scale(0.78)'
                      : 'translateY(0) scale(1)',
                    willChange: 'transform',
                    transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  Appointments
                </h1>

                <p
                  style={{
                    margin: 0,
                    height: adminAppointmentsHeaderCollapsed ? 0 : 21,
                    color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                    opacity: adminAppointmentsHeaderCollapsed ? 0 : 1,
                    overflow: 'hidden',
                    transform: adminAppointmentsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                    willChange: 'opacity, transform',
                    transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  Manage customer appointment requests.
                </p>

                <p
                  style={{
                    margin: 0,
                    height: adminAppointmentsHeaderCollapsed ? 0 : 17,
                    color: APK_EDIT_ITEM_UI.body55,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                    opacity: adminAppointmentsHeaderCollapsed ? 0 : 1,
                    overflow: 'hidden',
                    transform: adminAppointmentsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                    willChange: 'opacity, transform',
                    transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  {state.items.length} appointments
                </p>
              </section>

              <section
                className="ndjc-admin-appointments-settings-row"
                style={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr)',
                  gap: APK_EDIT_ITEM_UI.fieldGap,
                  alignItems: 'center'
                }}
              >
                <section
                  className="ndjc-admin-appointments-settings-summary-card"
                  role="button"
                  tabIndex={state.settingsSubmitting ? -1 : 0}
                  aria-label="Open booking settings"
                  style={{
                    minWidth: 0,
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    padding: adminAppointmentsHeaderCollapsed ? '5px 10px' : '7px 10px',
                    boxSizing: 'border-box',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    gap: APK_EDIT_ITEM_UI.fieldGap,
                    alignItems: 'center',
                    color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                    background: APK_EDIT_ITEM_UI.fieldBackground,
                    cursor: state.settingsSubmitting ? 'not-allowed' : 'pointer',
                    opacity: state.settingsSubmitting ? 0.62 : 1,
                    transition: 'padding 180ms cubic-bezier(0.2, 0, 0, 1), gap 180ms cubic-bezier(0.2, 0, 0, 1), opacity 120ms ease'
                  }}
                  onClick={() => {
                    if (state.settingsSubmitting) return
                    openBookingSettingsSheet()
                  }}
                  onKeyDown={event => {
                    if (state.settingsSubmitting) return
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    openBookingSettingsSheet()
                  }}
                >
                  <section
                    style={{
                      minWidth: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: adminAppointmentsHeaderCollapsed ? 2 : 6,
                      transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
                    }}
                  >
                    <span
                      style={{
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                        fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                        lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      Booking settings
                    </span>

                    <section
                      style={{
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: adminAppointmentsHeaderCollapsed ? 0 : 2,
                        transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
                      }}
                    >
                      <span
                        style={{
                          color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {bookingSettingsSummary}
                      </span>

                      <span
                        style={{
                          color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {bookingClosedDaysSummary}
                      </span>
                    </section>
                  </section>

                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                    style={{
                      color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                      opacity: adminAppointmentsHeaderCollapsed ? 0 : 0.72,
                      transform: adminAppointmentsHeaderCollapsed ? 'translateX(2px)' : 'translateX(0)',
                      transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                    }}
                  >
                    <path
                      d="M9 6l6 6-6 6"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </section>
              </section>

                <section
                  className="ndjc-admin-appointments-filter-title-row"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) 48px',
                    gap: adminAppointmentsHeaderCollapsed ? 8 : APK_EDIT_ITEM_UI.fieldGap,
                    alignItems: 'center',
                    transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  <section
                    style={{
                      minWidth: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: adminAppointmentsHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint,
                      transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
                    }}
                  >
                    <span
                      style={{
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                        fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                        lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      Filters
                    </span>

                    <span
                      style={{
                        height: adminAppointmentsHeaderCollapsed ? 0 : 17,
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                        fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                        lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                        fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                        opacity: adminAppointmentsHeaderCollapsed ? 0 : 1,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        transform: adminAppointmentsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                        willChange: 'opacity, transform',
                        transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                      }}
                    >
                      Filter past bookings by date.
                    </span>
                  </section>

                  <NdjcFilterIconButton
                    active={Boolean(state.historyDateFilter)}
                    label={state.historyDateFilter ? 'Clear date filter' : 'Open calendar filter'}
                    onClick={() => {
                      if (state.historyDateFilter) {
                        actions.onHistoryDateClear()
                        return
                      }

                      setShowHistoryDatePicker(true)
                    }}
                    icon={state.historyDateFilter ? (
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M7.2 7.2 16.8 16.8"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                        <path
                          d="M16.8 7.2 7.2 16.8"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </svg>
                    ) : (
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M7 4.8v2.4"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M17 4.8v2.4"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M5.8 8.6h12.4"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M6.8 6.2h10.4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6.8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M8.4 12.2h.1M12 12.2h.1M15.6 12.2h.1M8.4 15.4h.1M12 15.4h.1"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}
                  />
                </section>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(['list', 'day', 'week'] as const).map(mode => <NdjcPillButton key={mode}
                    selected={calendarMode === mode} onClick={() => setCalendarMode(mode)}>
                    {mode === 'list' ? 'List' : mode === 'day' ? 'Day' : 'Week'}
                  </NdjcPillButton>)}
                </div>
                {calendarMode === 'list' && <section
                  className="ndjc-admin-appointments-filter-column"
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: adminAppointmentsHeaderCollapsed ? 2 : 6,
                    transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
{state.historyDateFilter ? (
  <AppointmentFilterRow
    label="Date"
    options={[state.historyDateFilter]}
    selected={state.historyDateFilter}
    optionText={appointmentHistoryDateLabel}
    onSelected={() => setShowHistoryDatePicker(true)}
  />
) : (
  <AppointmentFilterRow
    label="Date"
    options={state.dateFilterOptions}
    selected={state.selectedDateFilter}
    optionText={appointmentFilterDateLabel}
    onSelected={actions.onDateFilterChange}
  />
)}

                  <AppointmentFilterRow
                    label="Status"
                    options={state.statusFilterOptions}
                    selected={state.selectedStatusFilter}
                    onSelected={actions.onStatusFilterChange}
                  />

                  <AppointmentFilterRow
                    label="Item"
                    options={state.serviceFilterOptions}
                    selected={state.selectedServiceFilter}
                    onSelected={actions.onServiceFilterChange}
                  />
                </section>}
              </section>
            </section>
        </NdjcAdminPullRefreshContainer>

        <NdjcSnackbarHost
          message={state.statusMessage?.toLowerCase() === 'no data.'
            ? null
            : state.statusMessage}
        />

        <AppointmentDetailsBottomSheet
          item={detailsItem}
          onClose={() => setDetailsItem(null)}
          onOpenProduct={actions.onOpenAppointmentProductDetail}
          adminActions={calendarMode === 'list' ? actions : calendarActions}
          statusSubmittingId={state.statusSubmittingId}
          assignment={calendarMode !== 'list' && state.employeeBookingEnabled && actions.onAssignEmployee
            ? { employees, onAssign: async (id, employeeId, updatedAt) => {
                const saved = await actions.onAssignEmployee!(id, employeeId, updatedAt)
                if (saved) { refreshCalendar(); setDetailsItem(null) }
                return saved
              } } : undefined}
        />
        <ShowcaseRescheduleDialog state={state.reschedule} actions={actions} />

        <AppointmentHistoryDatePickerSheet
          open={showHistoryDatePicker}
          selectedDate={state.historyDateFilter || ''}
          onSelect={value => {
            actions.onHistoryDateSelected(value)
            setShowHistoryDatePicker(false)
          }}
          onClose={() => setShowHistoryDatePicker(false)}
        />

        <NdjcFilterBottomSheet
          open={showBookingSettingsSheet}
          title="Booking settings"
          clearText=""
          applyText="Save settings"
          showPriceFields={false}
          showHeaderAction={false}
          showHeaderDivider={false}
          headerPaddingX={bookingSettingsSheetTitlePaddingX}
          showApplyButton={false}
          applyLoading={state.settingsSubmitting}
          onClose={() => {
            if (state.settingsSubmitting) return
            setShowBookingSettingsSheet(false)
            resetBookingSettingsDraftFromState()
          }}
          onApply={() => {
            if (state.settingsSubmitting) return

            void Promise.resolve(actions.onSettingsSave({
              enabled: bookingSettingsDraft.enabled,
              bookingWindowDays: bookingSettingsDraft.bookingWindowDays,
              availableHoursText: bookingSettingsDraft.availableHoursText,
              slotIntervalMinutes: bookingSettingsDraft.slotIntervalMinutes,
              closedDays: bookingSettingsDraft.closedDays,
              minimumNotice: bookingSettingsDraft.minimumNotice,
              defaultDurationMinutes: bookingSettingsDraft.defaultDurationMinutes,
              storeTimeZone: bookingSettingsDraft.storeTimeZone,
              employeeBookingEnabled: bookingSettingsDraft.employeeBookingEnabled,
              reminderMode: bookingSettingsDraft.reminderMode
            })).then(saved => {
              if (saved !== false) setShowBookingSettingsSheet(false)
            })
          }}
          onClear={() => {
            if (state.settingsSubmitting) return

            setBookingSettingsDraft(current => ({
              ...current,
              bookingWindowDays: 7,
              availableHoursText: '09:00 - 18:00',
              slotIntervalMinutes: 30,
              closedDays: [],
              minimumNotice: 'No notice'
            }))
          }}
        >
          <section
            className="ndjc-admin-booking-settings-content"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              display: 'grid',
              gap: APK_EDIT_ITEM_UI.sectionCardGap
            }}
          >
            <EditItemSectionCard className="ndjc-admin-booking-settings-card">
              <section
                className="ndjc-admin-booking-settings-inner"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  paddingLeft: bookingSettingsSheetInnerPaddingX,
                  paddingRight: bookingSettingsSheetInnerPaddingX,
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.sectionCardGap
                }}
              >
                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <NdjcToggleRow
                    label="Appointment booking"
                    labelNode={<EditItemSectionTitle title="Appointment booking" />}
                    checked={bookingSettingsDraft.enabled}
                    enabled={!state.settingsSubmitting}
                    onCheckedChange={nextEnabled => {
                      setBookingSettingsDraft(current => ({
                        ...current,
                        enabled: nextEnabled
                      }))
                    }}
                  />
                </section>

                <NdjcToggleRow
                  label="Employee booking"
                  labelNode={<EditItemSectionTitle title="Employee booking" />}
                  checked={bookingSettingsDraft.employeeBookingEnabled}
                  enabled={!state.settingsSubmitting}
                  onCheckedChange={value => updateBookingSettingsDraft({ employeeBookingEnabled: value })}
                />

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Booking window" />

                  <section
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map(days => (
                      <NdjcPillButton
                        key={days}
                        selected={bookingSettingsDraft.bookingWindowDays === days}
                        disabled={state.settingsSubmitting}
                        onClick={() => {
                          if (state.settingsSubmitting) return
                          updateBookingSettingsDraft({
                            bookingWindowDays: days
                          })
                        }}
                      >
                        {days === 1 ? '1 day' : `${days} days`}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Available hour" />

                  <section
                    className="ndjc-admin-booking-available-hour-row"
                    style={{
                      width: '100%',
                      minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                      boxSizing: 'border-box',
                      borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                      border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${APK_EDIT_ITEM_UI.fieldBorderColor}`,
                      background: APK_EDIT_ITEM_UI.fieldBackground,
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) 1px minmax(0, 1fr)',
                      alignItems: 'stretch',
                      overflow: 'hidden'
                    }}
                  >
                    <button
                      type="button"
                      disabled={state.settingsSubmitting}
                      style={{
                        width: '100%',
                        minWidth: 0,
                        minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                        border: 0,
                        borderRadius: 0,
                        padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                        background: 'transparent',
                        boxShadow: 'none',
                        cursor: state.settingsSubmitting ? 'not-allowed' : 'pointer',
                        opacity: state.settingsSubmitting ? 0.62 : 1,
                        appearance: 'none',
                        WebkitAppearance: 'none',
                        WebkitTapHighlightColor: 'transparent',
                        touchAction: 'manipulation'
                      }}
                      onClick={() => {
                        if (state.settingsSubmitting) return
                        setPendingAvailableTimeValue(normalizeAppointmentTimeText(availableHoursStart))
                        setEditingAvailableTimeTarget('start')
                      }}
                    >
                      <span
                        style={{
                          margin: 0,
                          color: APK_EDIT_ITEM_UI.body55,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: 650,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        Start
                      </span>

                      <strong
                        style={{
                          margin: 0,
                          color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                          fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                          fontWeight: 650,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {normalizeAppointmentTimeText(availableHoursStart)}
                      </strong>
                    </button>

                    <span
                      style={{
                        width: 1,
                        minHeight: '100%',
                        background: APK_EDIT_ITEM_UI.fieldBorderColor
                      }}
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      disabled={state.settingsSubmitting}
                      style={{
                        width: '100%',
                        minWidth: 0,
                        minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                        border: 0,
                        borderRadius: 0,
                        padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                        background: 'transparent',
                        boxShadow: 'none',
                        cursor: state.settingsSubmitting ? 'not-allowed' : 'pointer',
                        opacity: state.settingsSubmitting ? 0.62 : 1,
                        appearance: 'none',
                        WebkitAppearance: 'none',
                        WebkitTapHighlightColor: 'transparent',
                        touchAction: 'manipulation'
                      }}
                      onClick={() => {
                        if (state.settingsSubmitting) return
                        setPendingAvailableTimeValue(normalizeAppointmentTimeText(availableHoursEnd))
                        setEditingAvailableTimeTarget('end')
                      }}
                    >
                      <span
                        style={{
                          margin: 0,
                          color: APK_EDIT_ITEM_UI.body55,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: 650,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        End
                      </span>

                      <strong
                        style={{
                          margin: 0,
                          color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                          fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                          fontWeight: 650,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {normalizeAppointmentTimeText(availableHoursEnd)}
                      </strong>
                    </button>
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Default service duration" />
                  <section style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {Array.from(new Set([15, 30, 45, 60, 90, 120, bookingSettingsDraft.defaultDurationMinutes]))
                      .sort((a, b) => a - b).map(minutes => (
                        <NdjcPillButton
                          key={minutes}
                          selected={bookingSettingsDraft.defaultDurationMinutes === minutes}
                          disabled={state.settingsSubmitting}
                          onClick={() => updateBookingSettingsDraft({ defaultDurationMinutes: minutes })}
                        >
                          {minutes} min
                        </NdjcPillButton>
                      ))}
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}
                >
                  <EditItemSectionTitle title="Booking reminders" />
                  <section style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {([
                      ['off', 'Off'],
                      ['24h', '24 hours before'],
                      ['1h', '1 hour before'],
                      ['both', 'Both']
                    ] as const).map(([mode, label]) => (
                      <NdjcPillButton
                        key={mode}
                        selected={bookingSettingsDraft.reminderMode === mode}
                        disabled={state.settingsSubmitting}
                        onClick={() => updateBookingSettingsDraft({ reminderMode: mode })}
                      >
                        {label}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}
                >
                  <EditItemSectionTitle title="Store time zone" />
                  <input
                    aria-label="Store time zone"
                    value={bookingSettingsDraft.storeTimeZone}
                    disabled={state.settingsSubmitting}
                    placeholder="America/New_York"
                    onChange={event => updateBookingSettingsDraft({ storeTimeZone: event.target.value })}
                    style={{ width: '100%', padding: 10, border: '1px solid #d1d5db', borderRadius: 8 }}
                  />
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Slot interval" />

                  <section
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    {[30, 60].map(minutes => (
                      <NdjcPillButton
                        key={minutes}
                        selected={bookingSettingsDraft.slotIntervalMinutes === minutes}
                        disabled={state.settingsSubmitting}
                        onClick={() => {
                          if (state.settingsSubmitting) return
                          updateBookingSettingsDraft({
                            slotIntervalMinutes: minutes
                          })
                        }}
                      >
                        {minutes} min
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Closed days" />

                  <section
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                      <NdjcPillButton
                        key={day}
                        selected={bookingSettingsDraft.closedDays.includes(day)}
                        disabled={state.settingsSubmitting}
                        onClick={() => {
                          if (state.settingsSubmitting) return
                          toggleBookingClosedDayDraft(day)
                        }}
                      >
                        {day}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Minimum notice" />

                  <section
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    {[
                      'No notice',
                      '1 hour',
                      '2 hours',
                      '6 hours',
                      '12 hours',
                      '1 day',
                      '2 days',
                      '3 days'
                    ].map(notice => (
                      <NdjcPillButton
                        key={notice}
                        selected={bookingSettingsDraft.minimumNotice === notice}
                        disabled={state.settingsSubmitting}
                        onClick={() => {
                          if (state.settingsSubmitting) return
                          updateBookingSettingsDraft({
                            minimumNotice: notice
                          })
                        }}
                      >
                        {notice}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

                <NdjcControlPillButton
                  disabled={state.settingsSubmitting}
                  active={!state.settingsSubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (state.settingsSubmitting) return

                    void Promise.resolve(actions.onSettingsSave({
                      enabled: bookingSettingsDraft.enabled,
                      bookingWindowDays: bookingSettingsDraft.bookingWindowDays,
                      availableHoursText: bookingSettingsDraft.availableHoursText,
                      slotIntervalMinutes: bookingSettingsDraft.slotIntervalMinutes,
                      closedDays: bookingSettingsDraft.closedDays,
                      minimumNotice: bookingSettingsDraft.minimumNotice,
                      defaultDurationMinutes: bookingSettingsDraft.defaultDurationMinutes,
                      storeTimeZone: bookingSettingsDraft.storeTimeZone,
                      employeeBookingEnabled: bookingSettingsDraft.employeeBookingEnabled,
                      reminderMode: bookingSettingsDraft.reminderMode
                    })).then(saved => {
                      if (saved !== false) setShowBookingSettingsSheet(false)
                    })
                  }}
                >
                  {state.settingsSubmitting ? 'Saving...' : 'Save settings'}
                </NdjcControlPillButton>
              </section>
            </EditItemSectionCard>
          </section>
        </NdjcFilterBottomSheet>

        <NdjcFilterBottomSheet
          open={editingAvailableTimeTarget !== null}
          title={editingAvailableTimeTarget === 'start' ? 'Start time' : 'End time'}
          clearText=""
          applyText="Done"
          showPriceFields={false}
          showHeaderAction={false}
          showHeaderDivider={false}
          headerPaddingX={bookingSettingsSheetTitlePaddingX}
          showApplyButton={false}
          onClose={() => {
            setEditingAvailableTimeTarget(null)
            setPendingAvailableTimeValue(null)
          }}
          onApply={() => {
            setEditingAvailableTimeTarget(null)
            setPendingAvailableTimeValue(null)
          }}
          onClear={() => {
            setEditingAvailableTimeTarget(null)
            setPendingAvailableTimeValue(null)
          }}
        >
          <section
            className="ndjc-admin-booking-time-sheet-content"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              display: 'grid',
              gap: APK_EDIT_ITEM_UI.sectionCardGap
            }}
          >
            <EditItemSectionCard className="ndjc-admin-booking-time-sheet-card">
              <section
                className="ndjc-admin-booking-time-sheet-inner"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  paddingLeft: bookingSettingsSheetInnerPaddingX,
                  paddingRight: bookingSettingsSheetInnerPaddingX,
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.sectionCardGap
                }}
              >
                <section
                  className="ndjc-admin-booking-time-options"
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 8
                  }}
                >
                  {appointmentTimeOptions().map(time => {
                    const currentSelectedTime = pendingAvailableTimeValue
                      || (editingAvailableTimeTarget === 'start'
                        ? normalizeAppointmentTimeText(availableHoursStart)
                        : normalizeAppointmentTimeText(availableHoursEnd))
                    const active = currentSelectedTime === time

                    return (
                      <NdjcPillButton
                        key={time}
                        selected={active}
                        disabled={state.settingsSubmitting}
                        onClick={() => {
                          if (state.settingsSubmitting) return
                          setPendingAvailableTimeValue(time)
                        }}
                      >
                        {time}
                      </NdjcPillButton>
                    )
                  })}
                </section>

                <NdjcControlPillButton
                  disabled={state.settingsSubmitting || !pendingAvailableTimeValue}
                  active={!state.settingsSubmitting && Boolean(pendingAvailableTimeValue)}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (state.settingsSubmitting || !pendingAvailableTimeValue || !editingAvailableTimeTarget) return

                    const nextStart = editingAvailableTimeTarget === 'start'
                      ? pendingAvailableTimeValue
                      : normalizeAppointmentTimeText(availableHoursStart)
                    const nextEnd = editingAvailableTimeTarget === 'end'
                      ? pendingAvailableTimeValue
                      : normalizeAppointmentTimeText(availableHoursEnd)

                    updateBookingSettingsDraft({
                      availableHoursText: `${nextStart} - ${nextEnd}`
                    })
                    setEditingAvailableTimeTarget(null)
                    setPendingAvailableTimeValue(null)
                  }}
                >
                  Done
                </NdjcControlPillButton>
              </section>
            </EditItemSectionCard>
          </section>
        </NdjcFilterBottomSheet>
      </section>
    </NdjcUnifiedBackground>
  )
}
