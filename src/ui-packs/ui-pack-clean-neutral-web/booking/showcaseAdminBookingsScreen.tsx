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
import { ShowcaseBookingCalendar, type BookingCalendarMode } from './showcaseBookingCalendar'
import { BookingDepositInfo } from './showcaseBookingDepositInfo'
import { BookingDetailsPage } from './showcaseBookingDetailsPage'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointmentCard,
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
  NdjcAdminPullRefreshContainer,
  appointmentFilterDateLabel,
  appointmentHistoryDateLabel,
  AppointmentHistoryDatePickerSheet,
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
  rescheduleState,
  rescheduleActions
}: {
  item: ShowcaseAppointmentCard | null
  onClose: () => void
  onOpenProduct?: (dishId: string) => void
  adminActions?: Pick<ShowcaseAdminAppointmentsActions, 'onCopy' | 'onPending' | 'onConfirm' | 'onComplete' | 'onCancel' | 'onNoShow' | 'onContactCustomer' | 'onStartReschedule' | 'onSaveBookingChanges' | 'paymentAction'>
  statusSubmittingId?: string | null
  readOnly?: boolean
  assignment?: { employees: ShowcaseEmployee[]; loadError: boolean }
  rescheduleState?: ShowcaseRescheduleUiState | null
  rescheduleActions?: ShowcaseRescheduleActions
}) {
  const [draftStatus, setDraftStatus] = React.useState(item?.statusLabel || 'Pending')
  const [draftEmployee, setDraftEmployee] = React.useState(item?.employeeId || '')
  const [saveMessage, setSaveMessage] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const savingRef = React.useRef(false)
  const activeId = React.useRef(item?.id)
  activeId.current = item?.id
  const baseline = React.useRef({ status: item?.statusLabel || 'Pending',
    employeeId: item?.employeeId || '', updatedAt: item?.updatedAt || '' })
  const [refundMessage, setRefundMessage] = React.useState('')
  React.useEffect(() => {
    if (!item) return
    baseline.current = { status: item.statusLabel || 'Pending', employeeId: item.employeeId || '', updatedAt: item.updatedAt || '' }
    setDraftStatus(baseline.current.status)
    setDraftEmployee(baseline.current.employeeId)
    setSaveMessage('')
    setRefundMessage('')
  }, [item?.id])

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

        {adminActions && rescheduleActions && item.canReschedule && !readOnly ? (
          <ShowcaseReschedulePanel
            state={rescheduleState?.bookingId === item.id ? rescheduleState : null}
            actions={rescheduleActions}
            originalDate={item.preferredDate}
            originalTime={item.preferredTime}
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
                disabled={statusActionDisabled || saving || !['Pending', 'Confirmed'].includes(draftStatus)}
                onChange={value => { setDraftEmployee(value); setSaveMessage('') }} />}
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
                      setSaveMessage('')
                      if (!['Pending', 'Confirmed'].includes(status)) setDraftEmployee(baseline.current.employeeId)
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

              {saveMessage && <p role="alert" style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: 12 }}>{saveMessage}</p>}
              <NdjcControlPillButton
                disabled={statusActionDisabled || saving || !baseline.current.updatedAt ||
                  (draftStatus === baseline.current.status && draftEmployee === baseline.current.employeeId)}
                isLoading={statusSubmitting || saving}
                active
                tone="adminAction"
                fullWidth
                onClick={() => {
                  if (statusActionDisabled || savingRef.current || !baseline.current.updatedAt) return
                  const employeeId = draftEmployee !== baseline.current.employeeId ? draftEmployee : null
                  if (draftStatus === baseline.current.status && !employeeId) return
                  const id = item.id
                  savingRef.current = true
                  setSaving(true)
                  setSaveMessage('')
                  void adminActions.onSaveBookingChanges(id, draftStatus, employeeId, baseline.current.updatedAt).then(
                    result => {
                      if (activeId.current !== id) return
                      if (result) onClose()
                      else setSaveMessage('Unable to save. The booking or employee availability may have changed. Review the latest details and try again.')
                    },
                    () => { if (activeId.current === id) setSaveMessage('Unable to save changes. Please try again.') }
                  ).finally(() => { savingRef.current = false; setSaving(false) })
                }}
              >
                {statusSubmitting || saving ? 'Saving...' : 'Save changes'}
              </NdjcControlPillButton>
            </section>
          </EditItemSectionCard>
        ) : null}
      </section>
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
    {loadError ? <span role="status">Unable to load employees.</span> : item.canReschedule ? <>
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
  const wasRescheduling = React.useRef(Boolean(state.reschedule))
  React.useEffect(() => {
    if (wasRescheduling.current && !state.reschedule) refreshCalendar()
    wasRescheduling.current = Boolean(state.reschedule)
  }, [state.reschedule, refreshCalendar])
  const rescheduleStartedForRef = React.useRef('')
  React.useEffect(() => {
    const item = state.detailItem
    if (!item) {
      rescheduleStartedForRef.current = ''
      return
    }
    if (!item.canReschedule || state.settingsReadOnly) return
    if (state.reschedule?.bookingId === item.id) return
    const key = item.id + '|' + (item.updatedAt || '')
    if (rescheduleStartedForRef.current === key) return
    rescheduleStartedForRef.current = key
    actions.onStartReschedule(item.id)
  }, [state.detailItem?.id, state.detailItem?.updatedAt, state.detailItem?.canReschedule,
    state.settingsReadOnly, state.reschedule?.bookingId, actions.onStartReschedule])
  const [employees, setEmployees] = React.useState<ShowcaseEmployee[]>([])
  const [employeeLoadError, setEmployeeLoadError] = React.useState(false)
  const management = actions.employeeManagement
  React.useEffect(() => {
    if (!state.employeeBookingEnabled || !management) return
    let active = true
    setEmployeeLoadError(false)
    void management.loadForBookings().then(rows => { if (active) setEmployees(rows) })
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
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    // Calendar mode has a compact, two-row header with stable dimensions.
    // Keep the filter-dependent list header measured as before.
    expandedHeaderContentHeight: calendarMode === 'list' ? undefined : 125,
    collapsedHeaderContentHeight: calendarMode === 'list' ? undefined : 63,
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

  const calendarActions: ShowcaseAdminAppointmentsActions = {
    ...actions,
    onSaveBookingChanges: async (id, status, employeeId, updatedAt) => {
      const result = await actions.onSaveBookingChanges(id, status, employeeId, updatedAt)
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
              actions.onLoadCalendar ? <ShowcaseBookingCalendar mode={calendarMode} onModeChange={setCalendarMode}
                timeZone={state.storeTimeZone} employeeBookingEnabled={state.employeeBookingEnabled}
                availableHours={state.availableHoursText} closedDays={state.closedDays}
                breakStart={state.breakStartTime} breakEnd={state.breakEndTime}
                load={actions.onLoadCalendar} onOpen={actions.onOpenBookingDetails} revision={calendarRevision} />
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
                          <NdjcPillBadge selected>{appointmentStatusDisplayLabel(item)}</NdjcPillBadge>
                          {(state.employeeBookingEnabled || Boolean(item.employeeId)) && (!item.employeeId || item.employeeName !== undefined) && <NdjcPillBadge tone={item.employeeId ? 'positive' : 'outline'}>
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
              overflow: 'hidden',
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

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(['list', 'day', 'week'] as const).map(mode => <NdjcPillButton key={mode}
                    selected={calendarMode === mode} onClick={() => setCalendarMode(mode)}>
                    {mode === 'list' ? 'List' : mode === 'day' ? 'Day' : 'Week'}
                  </NdjcPillButton>)}
                </div>
                {calendarMode === 'list' && <>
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
                </>}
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
          readOnly={state.settingsReadOnly}
          assignment={state.employeeBookingEnabled
            ? { employees, loadError: employeeLoadError } : undefined}
          rescheduleState={state.reschedule}
          rescheduleActions={actions}
        />}
        <AppointmentHistoryDatePickerSheet
          open={showHistoryDatePicker}
          selectedDate={state.historyDateFilter || ''}
          onSelect={value => {
            actions.onHistoryDateSelected(value)
            setShowHistoryDatePicker(false)
          }}
          onClose={() => setShowHistoryDatePicker(false)}
        />


      </section>
    </NdjcUnifiedBackground>
  )
}
