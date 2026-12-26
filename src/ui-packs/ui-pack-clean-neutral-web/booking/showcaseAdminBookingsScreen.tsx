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
import { ShowcaseReschedulePanel } from './showcaseRescheduleDialog'
import { ShowcaseBookingCalendar, safeZone, type BookingCalendarMode } from './showcaseBookingCalendar'
import { AdminBookingWorkspace } from './showcaseAdminBookingWorkspace'
import { calendarToday, calendarWeekStart, isCalendarBookingStatus } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { bookingEmployeeStyle, bookingStatusFilterText, bookingStatusStyle } from '../common/showcaseBookingStatusStyles'
import { BookingDepositInfo } from './showcaseBookingDepositInfo'
import { BookingDetailsPage } from './showcaseBookingDetailsPage'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointmentCard,
  ShowcaseMerchantBookingEditorState,
  ShowcaseRescheduleActions,
  ShowcaseRescheduleUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  appointmentDetailTimeText,
  appointmentListTimeText,
  APK_SHELL_UI,
  APK_PAGE_SHELL_UI,
  NdjcChatBubbleIcon,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcUnifiedBackground,
  NdjcSelectField,
  NdjcPillButton,
  NdjcPillBadge,
  NdjcControlPillButton,
  NdjcFilterIconButton,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcAdminPullRefreshContainer,
  appointmentFilterDateLabel,
  appointmentHistoryDateLabel,
  AppointmentContactCopyLine,
  EditItemSectionTitle,
  EditItemSectionCard
} from '../showcaseCommonComponents'

function AppointmentDetailsPage({
  item,
  onClose,
  onOpenProduct,
  adminActions,
  statusSubmittingId = null,
  readOnly = false,
  assignment,
  editor,
  rescheduleState,
  rescheduleActions
}: {
  item: ShowcaseAppointmentCard | null
  onClose: () => void
  onOpenProduct?: (dishId: string) => void
  adminActions?: Pick<ShowcaseAdminAppointmentsActions, 'onCopy' | 'onPending' | 'onConfirm' | 'onComplete' | 'onCancel' | 'onNoShow' | 'onContactCustomer' | 'onBookingStatusDraftChange' | 'onBookingEmployeeDraftChange' | 'onSaveBookingEditor' | 'onConfirmBookingExit' | 'onDismissBookingExit' | 'paymentAction'>
  statusSubmittingId?: string | null
  readOnly?: boolean
  editor?: ShowcaseMerchantBookingEditorState | null
  assignment?: { employees: ShowcaseEmployee[]; loadError: boolean }
  rescheduleState?: ShowcaseRescheduleUiState | null
  rescheduleActions?: ShowcaseRescheduleActions
}) {
  const [refundMessage, setRefundMessage] = React.useState('')
  const draftStatus = editor?.status || item?.statusLabel || 'Pending'
  const draftEmployee = editor?.employeeId || ''

  if (!item) return null

  const sourceDishId = item.sourceDishId?.trim() || ''
  const canOpenProduct = Boolean(item.itemAvailable && sourceDishId && onOpenProduct)
  const statusSubmitting = Boolean(adminActions && statusSubmittingId === item.id)
  const customerCancelledLock = Boolean(adminActions && isAppointmentCancelledByCustomer(item))
  const statusActionDisabled = readOnly || statusSubmitting || customerCancelledLock || Boolean(item.depositStatusUnavailable)
  const displayStatusLabel = appointmentStatusDisplayLabel(item)
  const appointmentDetailInnerPaddingX = 0
  const appointmentDetailProductCardPaddingX = Math.max(
    0,
    25 - APK_EDIT_ITEM_UI.screenPadding
  )

  return (
    <BookingDetailsPage
      title={adminActions ? 'Appointment details' : 'Booking details'}
      subtitle={adminActions ? 'Review and manage this customer appointment.' : 'Review your appointment details.'}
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
              <BookingDepositInfo deposit={item.deposit} unavailable={item.depositStatusUnavailable} refundPolicy={item.depositRefundPolicyText} refundDeadline={item.depositRefundDeadlineText} />
              {item.deposit?.state === 'refund_failed' && adminActions?.paymentAction && (
                <NdjcControlPillButton fullWidth disabled={Boolean(refundMessage)}
                  onClick={() => {
                    setRefundMessage('Requesting refund retry…')
                    void adminActions.paymentAction!('retry_refund', { bookingId: item.id }).then(
                      () => setRefundMessage('Refund queued. Refresh to see the result.'),
                      () => setRefundMessage('Unable to retry refund. Close and reopen to try again.')
                    )
                  }}>Retry refund</NdjcControlPillButton>
              )}
              {refundMessage && <CustomerBookingDetailInfoLine label="Refund" value={refundMessage} />}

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

        {adminActions && rescheduleActions && item.canReschedule && !readOnly && ['Pending', 'Confirmed'].includes(draftStatus) ? (
          <ShowcaseReschedulePanel
            state={rescheduleState?.bookingId === item.id ? rescheduleState : null}
            actions={rescheduleActions} paidDeposit={item.deposit?.state === 'paid'}
          />
        ) : null}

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

              {assignment && <BookingEmployeeField item={item} employees={assignment.employees}
                loadError={assignment.loadError} selected={draftEmployee}
                disabled={statusActionDisabled || !editor || editor.saving || !['Pending', 'Confirmed'].includes(draftStatus)}
                onChange={adminActions.onBookingEmployeeDraftChange} />}
              <EditItemSectionTitle
                title="Appointment status"
                subtitle="The number on Admin Appointments shows Pending bookings. Change a Pending booking to another status to clear it."
              />

              <div style={{ color: APK_EDIT_ITEM_UI.body70, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight }}>
                <div>No-show: Available once the appointment starts.</div>
                {item.deposit?.state === 'paid' ? <div>Cancel · Cancelling a paid booking automatically refunds the deposit.</div> : null}
              </div>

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
                    disabled={statusActionDisabled || (status === 'No-show' && !editor?.canMarkNoShow)}
                    onClick={() => {
                      if (statusActionDisabled) return
                      adminActions.onBookingStatusDraftChange(status)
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

              {editor?.message && <p role="alert" style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: 12 }}>{editor.message}</p>}
              <NdjcControlPillButton
                disabled={statusActionDisabled || !editor?.canSave}
                isLoading={statusSubmitting || Boolean(editor?.saving)}
                active tone="adminAction" fullWidth
                onClick={() => {
                  void adminActions.onSaveBookingEditor().then(saved => { if (saved) onClose() })
                }}
              >
                {statusSubmitting || editor?.saving ? 'Saving...' : 'Save changes'}
              </NdjcControlPillButton>
            </section>
          </EditItemSectionCard>
        ) : null}
      </section>
      {editor?.pendingExit && adminActions && <NdjcBaseDialog
        title="Discard unsaved changes?"
        message="You have unsaved appointment changes. Leave and discard them?"
        confirmText="Discard" dismissText="Stay" destructiveConfirm
        onConfirmClick={adminActions.onConfirmBookingExit}
        onDismissClick={adminActions.onDismissBookingExit}
        onDismissRequest={adminActions.onDismissBookingExit}
      />}
    </BookingDetailsPage>
  )
}

function BookingEmployeeField({ item, employees, loadError, selected, disabled, onChange }: {
  item: ShowcaseAppointmentCard
  employees: ShowcaseEmployee[]
  loadError: boolean
  selected: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const eligible = employees.filter(e => canAssignEmployeeToService(e, item.sourceDishId))
  const value = eligible.some(e => e.id === selected) ? selected : ''
  return <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.fieldGap }}>
    <EditItemSectionTitle title="Assigned employee" subtitle="Choose an employee who can provide this service." />
    {selected && !eligible.some(e => e.id === selected) && <span>{employees.find(e => e.id === selected)?.name || 'Employee unavailable'}</span>}
    {loadError && !employees.length ? <span role="status">Unable to load employees.</span> : item.canReschedule ? <>
      <NdjcSelectField label="Assign employee" hideLabel value={value} disabled={disabled || !eligible.length}
        onChange={value => { if (value) onChange(value) }}>
        <option value="" disabled={Boolean(item.employeeId)}>Select employee</option>
        {eligible.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
      </NdjcSelectField>
      {!eligible.length && <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: 12 }}>No eligible employees for this service.</span>}
    </> : <span>{employees.find(e => e.id === item.employeeId)?.name || (item.employeeId ? 'Assigned employee' : 'Unassigned')}</span>}
  </section>
}

export function ShowcaseAdminAppointmentManager({
  state,
  actions
}: {
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
}) {
  const [calendarMode, setCalendarMode] = React.useState<BookingCalendarMode>('list')
  function changeCalendarMode(mode: BookingCalendarMode) {
    if (mode !== 'list' && state.selectedStatusFilter !== 'All' && !isCalendarBookingStatus(state.selectedStatusFilter)) {
      actions.onStatusFilterChange('All')
    }
    setCalendarMode(mode)
  }
  const bookingToday = state.bookingToday ?? calendarToday(safeZone(state.storeTimeZone || undefined))
  const [calendarDate, setCalendarDate] = React.useState(bookingToday)
  const followsToday = React.useRef(true)
  const onCalendarDateChange = (date: string) => {
    followsToday.current = date === bookingToday ||
      (calendarMode === 'week' && calendarWeekStart(date) === calendarWeekStart(bookingToday))
    setCalendarDate(date)
  }
  React.useEffect(() => {
    if (followsToday.current) setCalendarDate(bookingToday)
  }, [bookingToday])
  const listScrollRef = React.useRef<HTMLElement | null>(null)
  const listScrollTop = React.useRef(0)
  React.useLayoutEffect(() => {
    if (!state.detailItem && listScrollRef.current) listScrollRef.current.scrollTop = listScrollTop.current
  }, [state.detailItem])
  React.useEffect(() => {
    listScrollTop.current = 0
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0
  }, [calendarMode])
  const [calendarRevision, setCalendarRevision] = React.useState(0)
  const refreshCalendar = React.useCallback(() => setCalendarRevision(n => n + 1), [])
  const [employeeResult, setEmployeeResult] = React.useState<{ owner: typeof actions.employeeManagement; rows: ShowcaseEmployee[] } | null>(null)
  const [employeeLoadError, setEmployeeLoadError] = React.useState(false)
  const management = actions.employeeManagement
  const employees = employeeResult && employeeResult.owner === management ? employeeResult.rows : management?.readCachedForBookings?.() ?? []
  React.useEffect(() => {
    if (!state.employeeBookingEnabled || !management) return
    let active = true
    setEmployeeLoadError(false)
    void management.loadForBookings().then(rows => { if (active) setEmployeeResult({ owner: management, rows }) })
      .catch(() => { if (active) setEmployeeLoadError(true) })
    return () => { active = false }
  }, [state.employeeBookingEnabled, management])
  const [showHistoryDatePicker, setShowHistoryDatePicker] = React.useState(false)
  const adminAppointmentsListPaddingX = '25px'
  const {
    collapsed: adminAppointmentsHeaderCollapsed,
    headerRef,
    headerBottomPadding: adminAppointmentsHeaderBottomPadding,
    headerTotalHeight: adminAppointmentsHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: 4,
    collapsedHeaderBottomPadding: 4,
    // Calendar mode has a compact, two-row header with stable dimensions.
    // Keep the filter-dependent list header measured as before.
    expandedHeaderContentHeight: undefined,
    collapsedHeaderContentHeight: undefined,
    measureKey: [
      calendarMode,
      Boolean(state.detailItem),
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

  React.useEffect(() => {
    const targetId = state.focusedAdminAppointmentId?.trim() || ''
    if (!targetId) return

    const targetItem = state.items.find(item => item.id === targetId) || null
    if (!targetItem) return

    actions.onOpenBookingDetails(targetItem)
    actions.onConsumeFocusedAppointment()
  }, [
    state.focusedAdminAppointmentId,
    state.items
  ])

  React.useEffect(() => {
    if (!state.employeeBookingEnabled) return
    const selected = state.selectedEmployeeFilter
    if (employees.some(e => e.id === selected && e.archived)) {
      actions.onEmployeeFilterChange('all')
      return
    }
    if (calendarMode === 'list') return
    if (selected === 'unassigned') {
      actions.onEmployeeFilterChange('all')
      return
    }
    if (calendarMode === 'week' && (selected === 'all' || !employees.some(e => e.id === selected && !e.archived))) {
      const first = employees.find(e => e.active && !e.archived)
      if (first) actions.onEmployeeFilterChange(first.id)
    }
  }, [calendarMode, state.employeeBookingEnabled, state.selectedEmployeeFilter, employees, actions])

  const calendarActions: ShowcaseAdminAppointmentsActions = {
    ...actions,
    onSaveBookingEditor: async () => {
      const result = await actions.onSaveBookingEditor()
      if (result) refreshCalendar()
      return result
    },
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
        {(!state.detailItem || calendarMode !== 'list') && <div hidden={Boolean(state.detailItem)} style={{ position: 'absolute', inset: 0, display: state.detailItem ? 'none' : undefined }}>
        <NdjcAdminPullRefreshContainer
          isRefreshing={state.isRefreshing}
          onRefresh={async () => { await actions.onRefresh(); refreshCalendar() }}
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
              overflowAnchor: calendarMode === 'list' ? 'auto' : 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
            }}
            onScroll={event => {
              if (!state.detailItem) listScrollTop.current = event.currentTarget.scrollTop
              handleCollapseScroll(event)

              if (calendarMode === 'list') ndjcHandleLoadMoreScroll(
                event,
                state.pagination,
                actions.onLoadMore
              )
            }}
          >
            {calendarMode !== 'list' ? (
              calendarMode === 'week' && state.employeeBookingEnabled && !employees.some(e => e.id === state.selectedEmployeeFilter && !e.archived)
                ? <NdjcInlineEmptyState title={employeeLoadError ? "Unable to load employees" : "Select an employee"}
                    message="Select an employee to view the week." verticalPadding={0} />
                : actions.onLoadCalendar ? <ShowcaseBookingCalendar mode={calendarMode} onModeChange={changeCalendarMode}
                timeZone={state.storeTimeZone} employeeBookingEnabled={state.employeeBookingEnabled}
                date={calendarDate} onDateChange={onCalendarDateChange} employee={state.selectedEmployeeFilter}
                statusFilter={state.selectedStatusFilter} serviceFilter={state.selectedServiceFilter}
                availableHours={state.availableHoursText} closedDays={state.closedDays}
                breakStart={state.breakStartTime} breakEnd={state.breakEndTime}
                load={actions.onLoadCalendar} readCached={actions.readCachedCalendar} onOpen={actions.onOpenBookingDetails} revision={calendarRevision} />
                : <NdjcInlineEmptyState title="Calendar unavailable" message="Refresh and try again." verticalPadding={0} />
            ) : state.initialListLoading ? <NdjcListLoadingStatus text="Loading appointments…" /> : state.items.length ? (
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
                      onOpen={() => actions.onOpenBookingDetails(item)}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <NdjcPillBadge style={{ color: bookingStatusStyle(item.statusLabel).text,
                            background: bookingStatusStyle(item.statusLabel).background, border: '1px solid transparent' }}>
                            {bookingStatusFilterText(appointmentStatusDisplayLabel(item))}
                          </NdjcPillBadge>
                          {(state.employeeBookingEnabled || Boolean(item.employeeId)) && (!item.employeeId || item.employeeName !== undefined) && <NdjcPillBadge tone={item.employeeId ? undefined : 'outline'}
                            style={item.employeeId ? { ...bookingEmployeeStyle, border: '1px solid transparent' } : undefined}>
                            {item.employeeId ? item.employeeName || 'Assigned employee' : 'Unassigned'}
                          </NdjcPillBadge>}
                        </div>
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
              overflow: 'clip',
              transition: calendarMode === 'list'
                ? 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
                : 'none'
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

                <AdminBookingWorkspace mode={calendarMode} onModeChange={changeCalendarMode}
                  date={calendarDate} today={bookingToday} onDateChange={onCalendarDateChange}
                  employee={state.selectedEmployeeFilter} employees={employees} employeeLoadError={employeeLoadError}
                  state={state} actions={actions} historyPickerOpen={showHistoryDatePicker}
                  onHistoryPickerOpenChange={setShowHistoryDatePicker}
                  />
              </section>
            </section>
        </NdjcAdminPullRefreshContainer>
        </div>}

        <NdjcSnackbarHost
          message={state.statusMessage?.toLowerCase() === 'no data.'
            ? null
            : state.statusMessage}
        />

        {state.detailItem && <AppointmentDetailsPage
          item={state.detailItem}
          onClose={actions.onBack}
          onOpenProduct={actions.onOpenAppointmentProductDetail}
          adminActions={calendarMode === 'list' ? actions : calendarActions}
          statusSubmittingId={state.statusSubmittingId}
          editor={state.editor}
          readOnly={state.settingsReadOnly}
          assignment={state.employeeBookingEnabled
            ? { employees, loadError: employeeLoadError } : undefined}
          rescheduleState={state.reschedule}
          rescheduleActions={actions}
        />}

      </section>
    </NdjcUnifiedBackground>
  )
}
