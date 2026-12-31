'use client'

import { NdjcSecondaryButton } from '../common/showcaseControls'
import { NdjcCollapsibleWorkspaceHeader, useNdjcCollapsibleAdminHeader } from '../common/showcaseCollapsibleWorkspace'

import { NDJC_UI_COLORS } from '../common/showcaseColorConfig'
import { NDJC_TEXT } from '../common/showcaseTextConfig'
import { NdjcIconButton, NdjcSelectionCheckbox } from '../common/showcaseControls'
import { NdjcListContent } from '../common/showcaseLayout'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { NdjcCenteredListState } from '../common/showcaseLayout'
import { BookingDepositInfo, bookingDepositHistoryDisclosure } from './showcaseBookingDepositInfo'
import { BookingDateFilterPicker } from './showcaseBookingDateFilterPicker'
import { BookingDetailsPage } from './showcaseBookingDetailsPage'
import { bookingStatusBadgeStyle, bookingStatusFilterColor, bookingStatusFilterOptions, bookingStatusFilterSelectedBackground, bookingStatusFilterText } from '../common/showcaseBookingStatusStyles'

import {
  AppointmentCatalogItemCard,
  CustomerBookingDetailInfoLine
} from '../common/showcaseBooking'
import React from 'react'
import type {
  ShowcaseAppointmentCard,
  ShowcaseCustomerBookingsActions,
  ShowcaseCustomerBookingsUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  APK_FILTER_UI,
  APK_EDIT_ITEM_UI,
  APK_APPOINTMENT_UI,
  appointmentDetailTimeText,
  appointmentListTimeText,
  APK_SHELL_UI,
  NdjcChatBubbleIcon,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  ShowcaseBottomBar,
  NdjcUnifiedBackground,
  NdjcPillBadge,
  apkPillButtonStyle,
  EditItemBodySmallText,
  NdjcControlPillButton,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcFilterBottomSheet,
  NdjcCustomerPullRefreshContainer,
  appointmentFilterDateLabel,
  AppointmentContactCopyLine,
  EditItemSectionTitle,
  EditItemSectionCard
} from '../showcaseCommonComponents'
import { appointmentStatusDisplayLabel, AppointmentFilterRow } from '../common/showcaseBooking'

function paymentTimeRemaining(expiresAt: string | undefined, now: number) {
  const deadline = Date.parse(expiresAt || '')
  if (!Number.isFinite(deadline)) return null
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function PaymentCountdown({ remaining, variant }: { remaining: string; variant: 'list' | 'detail' }) {
  const [minutes, seconds] = remaining.split(':').map(Number)
  const urgent = minutes * 60 + seconds < 60
  const colors = NDJC_GLOBAL_UI_TOKENS.colors
  const color = urgent ? colors.danger : colors.warning
  const formatted = String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0')

  if (variant === 'detail') {
    return (
      <EditItemBodySmallText>
        Complete payment within{' '}
        <span style={{ color, fontSize: NDJC_TEXT.sizes.section, fontWeight: NDJC_TEXT.weights.medium, fontVariantNumeric: 'tabular-nums' }}>
          {formatted}
        </span>{' '}
        to reserve this time.
      </EditItemBodySmallText>
    )
  }

  return (
    <span style={{
      ...apkPillButtonStyle(true),
      gap: 4,
      color,
      background: urgent ? colors.dangerSoft : colors.warningSoft,
      fontSize: NDJC_TEXT.sizes.label,
      fontWeight: NDJC_TEXT.weights.medium,
      fontVariantNumeric: 'tabular-nums'
    }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" />
      </svg>
      {formatted}
    </span>
  )
}

function CustomerBookingDetailsFrame({ standalone, onClose, children }: {
  standalone: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  if (standalone) return <BookingDetailsPage title="Booking details" subtitle="Review your appointment details.">{children}</BookingDetailsPage>
  return <NdjcFilterBottomSheet open title="Booking details" clearText="" applyText="Done"
    showPriceFields={false} showHeaderAction={false} showHeaderDivider={false}
    headerPaddingX={APK_EDIT_ITEM_UI.screenPadding} showApplyButton={false}
    onClose={onClose} onClear={onClose} onApply={onClose}>{children}</NdjcFilterBottomSheet>
}

export function CustomerBookingDetails({
  item,
  onClose,
  onOpenProduct,
  onCancelBooking,
  onContinuePayment,
  paymentClock = Date.now(),
  onCopy,
  cancellationSubmittingId,
  standalone = false
}: {
  item: ShowcaseAppointmentCard | null
  onClose: () => void
  onOpenProduct?: (dishId: string) => void
  onCancelBooking?: (id: string) => void | Promise<void | boolean>
  onContinuePayment?: (id: string) => void | Promise<void>
  paymentClock?: number
  onCopy?: (label: string, value: string) => void
  cancellationSubmittingId?: string | null
  standalone?: boolean
}) {
  const cancelChoiceId = React.useId()
  const [cancelSelected, setCancelSelected] = React.useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false)
  const [resumingPaymentId, setResumingPaymentId] = React.useState<string | null>(null)

  React.useEffect(() => {
    setCancelSelected(false)
    setCancelConfirmOpen(false)
  }, [item?.id])

  const [clock, setClock] = React.useState(0)
  const cancelStart = item?.customerCancelStartMs
  React.useEffect(() => {
    if (cancelStart == null) return
    const delay = cancelStart - Date.now()
    if (delay <= 0) return
    const timer = window.setTimeout(() => setClock(Date.now()), Math.min(delay + 1, 2147483647))
    return () => window.clearTimeout(timer)
  }, [cancelStart, clock])

  if (!item) return null

const sourceDishId = item.sourceDishId?.trim() || ''
const canOpenProduct = Boolean(item.itemAvailable && sourceDishId && onOpenProduct)
  const canCancelBooking = Boolean(item.canCancelByCustomer && onCancelBooking &&
    item.customerCancelStartMs != null && Date.now() < item.customerCancelStartMs)
  const isCancelling = cancellationSubmittingId === item.id
  const awaitingPayment = item.deposit?.state === 'awaiting'
  const paymentRemaining = awaitingPayment ? paymentTimeRemaining(item.deposit?.expiresAt, paymentClock) : null
  const submitChangeDisabled = !cancelSelected || isCancelling
  const customerBookingDetailInnerPaddingX = Math.max(
    0,
    APK_EDIT_ITEM_UI.screenPadding - (standalone ? APK_EDIT_ITEM_UI.screenPadding : APK_FILTER_UI.sheetContentPaddingX)
  )
  const customerBookingDetailAppointmentCardPaddingX = Math.max(
    0,
    NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX - (standalone ? APK_EDIT_ITEM_UI.screenPadding : APK_FILTER_UI.sheetContentPaddingX)
  )

  return (
    <>
      <CustomerBookingDetailsFrame standalone={standalone} onClose={onClose}>
        <section
          className="ndjc-customer-booking-detail-content"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            display: 'grid',
            gap: APK_EDIT_ITEM_UI.sectionCardGap
          }}
        >
          <section
            className="ndjc-customer-booking-detail-product-wrap"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              paddingLeft: customerBookingDetailAppointmentCardPaddingX,
              paddingRight: customerBookingDetailAppointmentCardPaddingX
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
                    if (!standalone) onClose()
                    onOpenProduct?.(sourceDishId)
                  }
                : undefined}
            />
          </section>

          <EditItemSectionCard className="ndjc-customer-booking-detail-info-card">
            <section
              className="ndjc-customer-booking-detail-info-inner"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                paddingLeft: customerBookingDetailInnerPaddingX,
                paddingRight: customerBookingDetailInnerPaddingX,
                display: 'grid',
                gap: APK_EDIT_ITEM_UI.sectionCardGap
              }}
            >
              <EditItemSectionTitle
                title="Booking info"
                subtitle="Review your appointment details."
              />

              <section
                className="ndjc-customer-booking-detail-info-list"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.fieldGap
                }}
              >
<CustomerBookingDetailInfoLine
  label="Status"
  valueNode={(
    <NdjcPillBadge selected style={awaitingPayment ? undefined : bookingStatusBadgeStyle(appointmentStatusDisplayLabel(item))}>
      {awaitingPayment ? 'Awaiting payment' : appointmentStatusDisplayLabel(item)}
    </NdjcPillBadge>
  )}
/>

<CustomerBookingDetailInfoLine
  label="Time"
  value={item.timeRangeText || appointmentDetailTimeText(item.preferredDate, item.preferredTime)}
/>
<BookingDepositInfo deposit={item.deposit} unavailable={item.depositStatusUnavailable} />
{!item.depositStatusUnavailable && item.deposit &&
  ['paid', 'refund_pending', 'refunded', 'retained', 'refund_failed', 'partially_refunded'].includes(item.deposit.state) && (
    <EditItemBodySmallText>{bookingDepositHistoryDisclosure}</EditItemBodySmallText>
  )}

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
    onCopy={onCopy}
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

          {awaitingPayment ? (
            <EditItemSectionCard className="ndjc-customer-booking-detail-action-card">
              <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap,
                paddingLeft: customerBookingDetailInnerPaddingX, paddingRight: customerBookingDetailInnerPaddingX }}>
                <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.titleToHint }}>
                  <EditItemSectionTitle title="Payment" />
                  {paymentRemaining && paymentRemaining !== '0:00'
                    ? <PaymentCountdown remaining={paymentRemaining} variant="detail" />
                    : <EditItemBodySmallText>Payment time has ended. Refresh to check the latest status.</EditItemBodySmallText>}
                </div>
                <NdjcControlPillButton active tone="adminAction" fullWidth
                  isLoading={resumingPaymentId === item.id}
                  disabled={isCancelling || !paymentRemaining || paymentRemaining === '0:00'}
                  onClick={async () => {
                    if (!onContinuePayment || resumingPaymentId) return
                    setResumingPaymentId(item.id)
                    try {
                      await onContinuePayment(item.id)
                    } finally {
                      setResumingPaymentId(current => current === item.id ? null : current)
                    }
                  }}>
                  Continue payment
                </NdjcControlPillButton>
                <NdjcSecondaryButton fullWidth disabled={isCancelling || resumingPaymentId === item.id}
                  onClick={() => setCancelConfirmOpen(true)}>
                  Cancel payment reservation
                </NdjcSecondaryButton>
              </section>
            </EditItemSectionCard>
          ) : null}

          {!awaitingPayment && canCancelBooking ? (
            <EditItemSectionCard className="ndjc-customer-booking-detail-action-card">
              <section
                className="ndjc-customer-booking-detail-action-inner"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  paddingLeft: customerBookingDetailInnerPaddingX,
                  paddingRight: customerBookingDetailInnerPaddingX,
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.sectionCardGap
                }}
              >
                <EditItemSectionTitle
                  title="Booking action"
                  subtitle="Select cancellation, then submit the change."
                />

                <div
                  className="ndjc-customer-booking-cancel-choice"
                  style={{
                    width: '100%',
                    minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    gap: APK_EDIT_ITEM_UI.fieldGap
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center' }}>
                    <NdjcSelectionCheckbox
                      id={cancelChoiceId}
                      role="checkbox"
                      tone="brand"
                      label="Cancel this booking"
                      checked={cancelSelected}
                      disabled={isCancelling}
                      onCheckedChange={setCancelSelected}
                    />
                  </span>
                  <label
                    htmlFor={cancelChoiceId}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                      display: 'flex',
                      alignItems: 'center',
                      cursor: isCancelling ? 'default' : 'pointer',
                      color: isCancelling
                        ? NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText
                        : cancelSelected ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : APK_EDIT_ITEM_UI.body70,
                      fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                      fontWeight: NDJC_TEXT.weights.medium,
                      textAlign: 'left'
                    }}
                  >
                    Cancel this booking
                  </label>
                </div>

                {item.deposit?.state === 'paid' && (
                  <div style={{ display: 'grid', gap: 3, color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight }}>
                    <span>{item.depositRefundPolicyText || 'Refund eligibility will be confirmed by the server.'}</span>
                    {item.depositRefundDeadlineText && <span>{item.depositRefundDeadlineText}</span>}
                  </div>
                )}

                <NdjcControlPillButton
                  isLoading={isCancelling}
                  disabled={submitChangeDisabled}
                  active={!submitChangeDisabled}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (submitChangeDisabled) return
                    setCancelConfirmOpen(true)
                  }}
                >
                  {isCancelling ? 'Submitting...' : 'Submit change'}
                </NdjcControlPillButton>
              </section>
            </EditItemSectionCard>
          ) : null}
        </section>
      </CustomerBookingDetailsFrame>

      {cancelConfirmOpen ? (
        <NdjcBaseDialog
          title="Confirm cancellation"
          message={awaitingPayment ? 'Cancel this unpaid reservation and release the time slot?' :
            item.customerCancelMessage || "Refund eligibility will be confirmed by the server."}
          confirmText="Confirm"
          cancelText="Keep booking"
          destructiveConfirm
          confirmLoading={isCancelling}
          confirmEnabled={!isCancelling}
          onConfirm={() => {
            if (isCancelling) return

            void Promise.resolve(onCancelBooking?.(item.id)).then(result => {
              setCancelConfirmOpen(false)
              if (result !== false) onClose()
            })
          }}
          onCancel={() => {
            if (isCancelling) return
            setCancelConfirmOpen(false)
          }}
          onDismissRequest={() => {
            if (isCancelling) return
            setCancelConfirmOpen(false)
          }}
        />
      ) : null}
    </>
  )
}

function AppointmentCard({
  item,
  paymentClock,
  onOpenDetails,
  onContactMerchant
}: {
  item: ShowcaseAppointmentCard
  paymentClock: number
  onOpenProduct?: (dishId: string) => void
  onOpenDetails?: (item: ShowcaseAppointmentCard) => void
  onContactMerchant?: (id: string) => void
}) {
  const linkedItemAvailable = Boolean(item.itemAvailable && item.sourceDishId)

  return (
    <AppointmentCatalogItemCard
      title={item.serviceTitle || 'General appointment'}
      imageUrl={item.imageUrl}
      priceTextValue={null}
      categoryText={null}
      isRecommended={item.isRecommended}
      itemAvailable={linkedItemAvailable}
      allowClickWhenUnavailable
      onOpen={() => onOpenDetails?.(item)}
      middle={
        <span
          style={{
            color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
            fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
            lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
            fontWeight: NDJC_TEXT.weights.medium,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {appointmentListTimeText(item.preferredDate, item.preferredTime)}
        </span>
      }
      bottom={
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <NdjcPillBadge selected={item.deposit?.state === 'awaiting'}
            style={item.deposit?.state === 'awaiting' ? undefined : bookingStatusBadgeStyle(appointmentStatusDisplayLabel(item))}>
            {item.deposit?.state === 'awaiting' ? 'Awaiting payment' : bookingStatusFilterText(appointmentStatusDisplayLabel(item))}
          </NdjcPillBadge>
          {item.deposit?.state === 'awaiting' && paymentTimeRemaining(item.deposit.expiresAt, paymentClock) && (
            <PaymentCountdown remaining={paymentTimeRemaining(item.deposit.expiresAt, paymentClock)!} variant="list" />
          )}
        </span>
      }
      trailing={
        onContactMerchant && linkedItemAvailable && item.deposit?.state !== 'awaiting' ? (
          <NdjcIconButton
            type="button"
            aria-label="Chat merchant"
            title="Chat merchant"
            onClick={event => {
              event.stopPropagation()
              onContactMerchant(item.id)
            }}
          >
            <NdjcChatBubbleIcon />
          </NdjcIconButton>
        ) : null
      }
    />
  )
}

export function ShowcaseCustomerBookingsScreen({
  state,
  actions
}: {
  state: ShowcaseCustomerBookingsUiState
  actions: ShowcaseCustomerBookingsActions
}) {
  const listScrollRef = React.useRef<HTMLElement | null>(null)
  const listScrollTop = React.useRef(0)
  React.useLayoutEffect(() => {
    if (!state.detailItem && listScrollRef.current) listScrollRef.current.scrollTop = listScrollTop.current
  }, [state.detailItem])
  const [paymentClock, setPaymentClock] = React.useState(Date.now)
  const refreshedExpiredPayments = React.useRef(new Set<string>())
  const hasPendingPayment = state.items.some(item => item.deposit?.state === 'awaiting')
  React.useEffect(() => {
    if (!hasPendingPayment) return
    setPaymentClock(Date.now())
    const timer = window.setInterval(() => setPaymentClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hasPendingPayment])
  React.useEffect(() => {
    const expired = state.items.filter(item => item.deposit?.state === 'awaiting' &&
      paymentTimeRemaining(item.deposit.expiresAt, paymentClock) === '0:00' &&
      !refreshedExpiredPayments.current.has(item.id))
    if (!expired.length) return
    expired.forEach(item => refreshedExpiredPayments.current.add(item.id))
    actions.onRefresh()
  }, [state.items, paymentClock, actions])
  const bookingsListPaddingX = `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px`
  const {
    collapsed: bookingsHeaderCollapsed,
    headerRef,
    headerBottomPadding: bookingsHeaderBottomPadding,
    headerTotalHeight: bookingsHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    measureKey: [
      state.items.length,
      state.selectedDateFilter,
      state.selectedStatusFilter,
      state.selectedServiceFilter,
      state.dateFilterOptions.join(','),
      state.statusFilterOptions.join(','),
      state.serviceFilterOptions.join(',')
    ].join('|')
  })

  React.useEffect(() => {
    const targetId = state.focusedCustomerAppointmentId?.trim() || ''
    if (!targetId) return

    const targetItem = state.items.find(item => item.id === targetId) || null
    if (!targetItem) return

    actions.onOpenBookingDetails(targetItem)
    actions.onConsumeFocusedAppointment()
  }, [
    state.focusedCustomerAppointmentId,
    state.items
  ])

return (
  <NdjcUnifiedBackground
    topNav={{
      onBack: actions.onBack,
      onHome: actions.onBackToHome
    }}
    bottomBar={state.detailItem ? false :
<ShowcaseBottomBar
  actions={actions}
  activeTab="Appointments"
  showAppointments={state.bottomBar.showAppointments}
  showChatDot={state.bottomBar.showChatDot}
  showBookingsDot={state.bottomBar.showBookingsDot}
  showAnnouncementsDot={state.bottomBar.showAnnouncementsDot}
/>
    }
  >
      <section
        className="ndjc-apk-bookings-screen"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        {!state.detailItem && <div style={{ position: 'absolute', inset: 0 }}>
        <NdjcCustomerPullRefreshContainer
          isRefreshing={state.isRefreshing}
          onRefresh={actions.onRefresh}
        >
          <section
            ref={listScrollRef}
            className="ndjc-bookings-list ndjc-workspace-scroll"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              width: '100%',
              height: '100%',
              minHeight: 0,
              background: NDJC_UI_COLORS.pageBackground,
              padding: `${listTopPadding}px ${bookingsListPaddingX} calc(var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, 84px) + ${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px)`,
              display: 'grid',
              alignContent: state.items.length ? 'start' : 'stretch',
              gridTemplateRows: state.items.length ? undefined : 'minmax(0, 1fr)',
              gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap,
              overflowY: 'auto',
              overflowX: 'hidden',
              WebkitOverflowScrolling: 'touch',
              boxSizing: 'border-box'
            }}
            onScroll={event => {
              listScrollTop.current = event.currentTarget.scrollTop
              handleCollapseScroll(event)

              ndjcHandleLoadMoreScroll(
                event,
                state.pagination,
                actions.onLoadMore
              )
            }}
          >
            {state.initialListLoading ? <NdjcListLoadingStatus text="Loading bookings…" /> : state.items.length ? (
              <NdjcListContent
                className="ndjc-bookings-list-items"
              >
                {state.items.map(item => (
                  <AppointmentCard
                    key={item.id}
                    item={item}
                    paymentClock={paymentClock}
                    onOpenProduct={actions.onOpenAppointmentProductDetail}
                    onOpenDetails={actions.onOpenBookingDetails}
                    onContactMerchant={actions.onContactMerchant}
                  />
                ))}

                <NdjcPaginationFooter
                  pagination={state.pagination}
                  idleText="Load more"
                  loadingText="Loading more..."
                  endText="No more bookings"
                  onLoadMore={actions.onLoadMore}
                />
              </NdjcListContent>
            ) : (
              <NdjcCenteredListState
                className="ndjc-bookings-empty-wrap"
              >
                <NdjcInlineEmptyState
                  title="No bookings yet"
                  message="Your appointment requests will appear here after you submit a booking."
                  verticalPadding={0}
                />
              </NdjcCenteredListState>
            )}
          </section>
        </NdjcCustomerPullRefreshContainer>
        </div>}

        {!state.detailItem && <NdjcCollapsibleWorkspaceHeader
            className="ndjc-bookings-filter-card-wrap" height={bookingsHeaderHeight} bottomPadding={bookingsHeaderBottomPadding}
            collapsed={bookingsHeaderCollapsed} contentRef={headerRef}
          >
          <section
            ref={headerRef}
            className="ndjc-bookings-filter-card"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: bookingsHeaderCollapsed ? NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.collapsedControlGap : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap,

            }}
          >
            <section
              className="ndjc-bookings-title-block"
              style={{
                width: '100%',
                display: 'grid',
                gap: bookingsHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint,
                marginBottom: bookingsHeaderCollapsed ? 0 : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.titleToControls - NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap
              }}
            >
              <NdjcPageTitle
                style={{
                  margin: 0,
                  color: NDJC_ADMIN_TOOL_UI.emphasis,
                  transformOrigin: 'left top',
                  transform: bookingsHeaderCollapsed
                    ? 'translateY(-3px) scale(0.78)'
                    : 'translateY(0) scale(1)',

                  transition: 'transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
                }}
              >
                My bookings
              </NdjcPageTitle>

              <p
                style={{
                  margin: 0,
                  height: bookingsHeaderCollapsed ? 0 : 21,
                  color: APK_EDIT_ITEM_UI.body70,
                  fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                  opacity: bookingsHeaderCollapsed ? 0 : 1,
                  overflow: 'hidden',
                  transform: bookingsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',

                  transition: 'opacity var(--ndjc-workspace-fade-duration) var(--ndjc-workspace-easing), transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
                }}
              >
                Manage your appointment requests.
              </p>

              <p
                style={{
                  margin: 0,
                  height: bookingsHeaderCollapsed ? 0 : 17,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                  opacity: bookingsHeaderCollapsed ? 0 : 1,
                  overflow: 'hidden',
                  transform: bookingsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',

                  transition: 'opacity var(--ndjc-workspace-fade-duration) var(--ndjc-workspace-easing), transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
                }}
              >
                {state.items.length} bookings
              </p>
            </section>

            <section
              className="ndjc-bookings-filter-column"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.filterRowGap,

              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <div style={{ flex: '1 1 0', minWidth: 0 }}>
                  <AppointmentFilterRow label="Date" rowHeight={40} pillHeight={24}
                    options={Array.from(new Set([...state.dateFilterOptions.filter(value => value !== 'History'),
                      ...(state.selectedDateFilter !== 'All' && state.selectedDateFilter !== 'History' ? [state.selectedDateFilter] : [])]))}
                    selected={state.selectedDateFilter} optionText={appointmentFilterDateLabel}
                    onSelected={actions.onDateFilterChange} />
                </div>
                <BookingDateFilterPicker label="Open calendar filter"
                  value={state.selectedDateFilter === 'All' ? '' : state.selectedDateFilter}
                  scope={actions.calendarDateScope} filters={[state.selectedStatusFilter, state.selectedServiceFilter]}
                  load={actions.onLoadCalendarDates} cache={actions.calendarDateCache} onChange={value => actions.onDateFilterChange(value || 'All')} />
              </div>

              <AppointmentFilterRow
                label="Status"
                alignBottom={!bookingsHeaderCollapsed && !state.serviceFilterOptions.length}
                options={bookingStatusFilterOptions(state.statusFilterOptions)}
                selected={state.selectedStatusFilter}
                optionText={bookingStatusFilterText}
                optionColor={bookingStatusFilterColor}
                optionSelectedBackground={bookingStatusFilterSelectedBackground}
                onSelected={actions.onStatusFilterChange}
              />

              <AppointmentFilterRow
                label="Item"
                alignBottom={!bookingsHeaderCollapsed}
                options={state.serviceFilterOptions}
                selected={state.selectedServiceFilter}
                onSelected={actions.onServiceFilterChange}
              />
            </section>
          </section>
        </NdjcCollapsibleWorkspaceHeader>}

        <NdjcSnackbarHost
          message={state.statusMessage?.toLowerCase() === 'no data.'
            ? null
            : state.statusMessage}
        />

        <CustomerBookingDetails
          item={state.detailItem || null}
          standalone
          onClose={actions.onBack}
          onOpenProduct={actions.onOpenAppointmentProductDetail}
          onCancelBooking={actions.onCancelBooking}
          onContinuePayment={actions.onContinuePayment}
          paymentClock={paymentClock}
          onCopy={actions.onCopy}
          cancellationSubmittingId={state.cancellationSubmittingId}
        />
      </section>
    </NdjcUnifiedBackground>
  )
}
