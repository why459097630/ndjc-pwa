'use client'
import { BookingDepositInfo, bookingDepositHistoryDisclosure } from './showcaseBookingDepositInfo'
import { BookingDetailsPage } from './showcaseBookingDetailsPage'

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
  useNdjcCollapsibleAdminHeader,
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
        <span style={{ color, fontSize: 18, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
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
      fontSize: 13,
      fontWeight: 600,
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
  const [cancelSelected, setCancelSelected] = React.useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false)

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
    25 - (standalone ? APK_EDIT_ITEM_UI.screenPadding : APK_FILTER_UI.sheetContentPaddingX)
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
    <NdjcPillBadge selected>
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
                  disabled={isCancelling || !paymentRemaining || paymentRemaining === '0:00'}
                  onClick={() => { void onContinuePayment?.(item.id) }}>
                  {isCancelling ? 'Please wait...' : 'Continue payment'}
                </NdjcControlPillButton>
                <NdjcControlPillButton tone="adminAction" fullWidth disabled={isCancelling}
                  onClick={() => setCancelConfirmOpen(true)}>
                  Cancel payment reservation
                </NdjcControlPillButton>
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

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={cancelSelected}
                  disabled={isCancelling}
                  className="ndjc-customer-booking-cancel-choice"
                  style={{
                    width: '100%',
                    minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
                    border: 0,
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    padding: '0 2px',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    gap: APK_EDIT_ITEM_UI.fieldGap,
                    color: isCancelling
                      ? NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText
                      : NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                    background: 'transparent',
                    boxShadow: 'none',
                    cursor: isCancelling ? 'default' : 'pointer',
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    WebkitTapHighlightColor: 'transparent',
                    touchAction: 'manipulation'
                  }}
                  onClick={() => {
                    if (isCancelling) return
                    setCancelSelected(value => !value)
                  }}
                >
<span
  aria-hidden="true"
  style={{
    position: 'relative',
    width: 20,
    height: 20,
    minWidth: 20,
    borderRadius: 999,
    boxSizing: 'border-box',
    display: 'block',
    border: `1.5px solid ${
      cancelSelected
        ? APK_APPOINTMENT_UI.brand
        : NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText
    }`,
    background: cancelSelected
      ? APK_APPOINTMENT_UI.brand
      : 'transparent',
    transition: 'background 140ms ease, border-color 140ms ease'
  }}
>
  {cancelSelected ? (
    <span
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: 7,
        height: 7,
        borderRadius: 999,
        background: '#ffffff',
        transform: 'translate(-50%, -50%)'
      }}
    />
  ) : null}
</span>

                  <span
                    style={{
                      minWidth: 0,
                      color: cancelSelected
                        ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis
                        : APK_EDIT_ITEM_UI.body70,
                      fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                      fontWeight: 600,
                      textAlign: 'left'
                    }}
                  >
                    Cancel this booking
                  </span>
                </button>

                {item.deposit?.state === 'paid' && (
                  <div style={{ display: 'grid', gap: 3, color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight }}>
                    <span>{item.depositRefundPolicyText || 'Refund eligibility will be confirmed by the server.'}</span>
                    {item.depositRefundDeadlineText && <span>{item.depositRefundDeadlineText}</span>}
                  </div>
                )}

                <NdjcControlPillButton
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
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <NdjcPillBadge selected>
            {item.deposit?.state === 'awaiting' ? 'Awaiting payment' : appointmentStatusDisplayLabel(item)}
          </NdjcPillBadge>
          {item.deposit?.state === 'awaiting' && paymentTimeRemaining(item.deposit.expiresAt, paymentClock) && (
            <PaymentCountdown remaining={paymentTimeRemaining(item.deposit.expiresAt, paymentClock)!} variant="list" />
          )}
        </span>
      }
      trailing={
        onContactMerchant && linkedItemAvailable && item.deposit?.state !== 'awaiting' ? (
          <button
            type="button"
            aria-label="Chat merchant"
            title="Chat merchant"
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
              onContactMerchant(item.id)
            }}
          >
            <NdjcChatBubbleIcon />
          </button>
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
  const bookingsListPaddingX = '25px'
  const bookingsExpandedHeaderContentHeight = 185
  const bookingsCollapsedHeaderContentHeight = 130
  const {
    collapsed: bookingsHeaderCollapsed,
    headerRef,
    headerBottomPadding: bookingsHeaderBottomPadding,
    headerTotalHeight: bookingsHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: bookingsExpandedHeaderContentHeight,
    collapsedHeaderContentHeight: bookingsCollapsedHeaderContentHeight,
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
            className="ndjc-bookings-list"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              width: '100%',
              height: '100%',
              minHeight: 0,
              background: '#e9efed',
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
              <section
                className="ndjc-bookings-list-items"
                style={{
                  width: '100%',
                  maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                  margin: '0 auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
                }}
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
              </section>
            ) : (
              <section
                className="ndjc-bookings-empty-wrap"
                style={{
                  width: '100%',
                  maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                  height: '100%',
                  minHeight: 0,
                  margin: '0 auto',
                  display: 'grid',
                  placeItems: 'center'
                }}
              >
                <NdjcInlineEmptyState
                  title="No bookings yet"
                  message="Your appointment requests will appear here after you submit a booking."
                  verticalPadding={0}
                />
              </section>
            )}
          </section>
        </NdjcCustomerPullRefreshContainer>
        </div>}

        {!state.detailItem && <section
          className="ndjc-bookings-filter-card-wrap"
          style={{
            position: 'absolute',
            zIndex: 3,
            top: 0,
            left: 0,
            right: 0,
            width: '100%',
            height: bookingsHeaderHeight,
            boxSizing: 'border-box',
            background: APK_SHELL_UI.pageBg,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
            padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${bookingsHeaderBottomPadding}px`,
            overflow: 'hidden',
            transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
          }}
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
              gap: bookingsHeaderCollapsed
                ? 4
                : 8,
              transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
            }}
          >
            <section
              className="ndjc-bookings-title-block"
              style={{
                width: '100%',
                display: 'grid',
                gap: bookingsHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint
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
                  transform: bookingsHeaderCollapsed
                    ? 'translateY(-3px) scale(0.78)'
                    : 'translateY(0) scale(1)',
                  willChange: 'transform',
                  transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                }}
              >
                My bookings
              </h1>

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
                  willChange: 'opacity, transform',
                  transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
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
                  willChange: 'opacity, transform',
                  transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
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
                gap: bookingsHeaderCollapsed ? 2 : 6,
                transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              <AppointmentFilterRow
                label="Date"
                options={state.dateFilterOptions}
                selected={state.selectedDateFilter}
                optionText={appointmentFilterDateLabel}
                onSelected={actions.onDateFilterChange}
              />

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
            </section>
          </section>
        </section>}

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
