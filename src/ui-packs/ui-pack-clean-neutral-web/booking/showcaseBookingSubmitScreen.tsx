'use client'

import React from 'react'
import { formatDepositAmount } from '@/contracts/showcase-ui/bookingPayments'
import { utf8ByteLength, trimToUtf8Bytes } from '@/lib/text/utf8'
import type {
  ShowcaseAppointmentsActions,
  ShowcaseAppointmentsUiState
} from '@/contracts/showcase-ui'
import {
  cx,
  NDJC_GLOBAL_UI_TOKENS,
  APK_FILTER_UI,
  APK_EDIT_ITEM_UI,
  APK_APPOINTMENT_UI,
  apkAppointmentColumnStyle,
  apkAppointmentSectionTitleStyle,
  apkAppointmentWarningBoxStyle,
  appointmentDetailTimeText,
  APK_CORE_UI,
  NdjcTextField, NdjcSelectField,
  NdjcUnifiedBackground,
  NdjcPillButton,
  NdjcControlPillButton,
  NdjcBaseDialog,
  MutedText,
  normalizeAppointmentTimeText,
  AppointmentDatePill,
  useNdjcHorizontalDragScroll,
  EditItemSpacer,
  EditItemHeaderText,
  EditItemSectionTitle,
  EditItemBodySmallText,
  EditItemSectionCard
} from '../showcaseCommonComponents'
import { AppointmentCatalogItemCard, CustomerBookingDetailInfoLine } from '../common/showcaseBooking'

function AppointmentBookingProductSection({
  product,
  enabled,
  onOpenProductDetail
}: {
  product: ShowcaseAppointmentsUiState['product']
  enabled: boolean
  onOpenProductDetail: (dishId: string) => void
}) {
  return (
    <section className="ndjc-appointment-booking-product-section" style={apkAppointmentColumnStyle}>
      <h3 style={apkAppointmentSectionTitleStyle}>
        Booking for
      </h3>

      {product ? (
        <AppointmentCatalogItemCard
          title={product.title}
          imageUrl={product.imageUrl}
          priceTextValue={product.priceText}
          originalPriceTextValue={product.originalPriceText}
          discountPriceTextValue={product.discountPriceText}
          categoryText={null}
          isRecommended={product.isRecommended}
          showRecommendedBadge
          itemAvailable={enabled}
          allowClickWhenUnavailable={false}
          onOpen={() => onOpenProductDetail(product.dishId)}
        />
      ) : (
        <section style={apkAppointmentWarningBoxStyle}>
          <p
            style={{
              margin: 0,
              fontSize: APK_APPOINTMENT_UI.bodySmallSize,
              lineHeight: APK_APPOINTMENT_UI.bodySmallLineHeight,
              fontWeight: APK_APPOINTMENT_UI.bodySmallWeight
            }}
          >
            Please open an item first, then book from its detail page.
          </p>
        </section>
      )}
    </section>
  )
}

export function AppointmentCalendarMonthDayButton({
  text,
  active,
  onClick
}: {
  text: string
  active: boolean
  onClick: () => void
}) {
  const daySize = APK_APPOINTMENT_UI.calendarDayHeight

  return (
    <span
      className={cx('ndjc-appointment-calendar-month-day-button', active && 'is-selected')}
      style={{
        width: '100%',
        height: daySize,
        minHeight: daySize,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <button
        type="button"
        className={cx('ndjc-appointment-calendar-month-day-inner-button', active && 'is-selected')}
        style={{
          width: daySize,
          height: daySize,
          minWidth: daySize,
          maxWidth: daySize,
          padding: 0,
          border: `${active ? 0 : APK_CORE_UI.pillBorderWidth}px solid ${APK_CORE_UI.border}`,
          borderRadius: 999,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: active ? APK_CORE_UI.white : APK_CORE_UI.black,
          background: active ? APK_CORE_UI.brand : APK_CORE_UI.chipUnselectedBg,
          boxShadow: 'none',
          fontSize: APK_CORE_UI.pillFontSize,
          lineHeight: 1,
          fontWeight: 500,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          cursor: 'pointer',
          boxSizing: 'border-box',
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'manipulation',
          userSelect: 'none',
          ['--ndjc-pill-pressed-scale' as string]: String(APK_FILTER_UI.chipPressedScale)
        } as React.CSSProperties}
        onClick={onClick}
        aria-pressed={active}
      >
        <span
          style={{
            width: '100%',
            height: '100%',
            minWidth: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            lineHeight: 1,
            transform: 'translateY(1px)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {text}
        </span>
      </button>
    </span>
  )
}

function AppointmentCustomerDateRow({
  title,
  options,
  selected,
  enabled,
  onSelected
}: {
  title: string
  options: ShowcaseAppointmentsUiState['dateOptions']
  selected: string
  enabled: boolean
  onSelected: (value: string) => void
}) {
  const horizontalScroll = useNdjcHorizontalDragScroll()

  if (!options.length) {
    return (
      <section className="ndjc-appointment-customer-date-row" style={apkAppointmentColumnStyle}>
        <h3 style={apkAppointmentSectionTitleStyle}>
          {title}
        </h3>

        <MutedText>No booking dates are available.</MutedText>
      </section>
    )
  }

  return (
    <section className="ndjc-appointment-customer-date-row" style={apkAppointmentColumnStyle}>
      <h3 style={apkAppointmentSectionTitleStyle}>
        {title}
      </h3>

      <div
        ref={horizontalScroll.scrollRef}
        onPointerDown={horizontalScroll.onPointerDown}
        onPointerMove={horizontalScroll.onPointerMove}
        onPointerUp={horizontalScroll.onPointerUp}
        onPointerCancel={horizontalScroll.onPointerCancel}
        onPointerLeave={horizontalScroll.onPointerLeave}
        style={{
          width: '100%',
          maxWidth: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          overflowX: 'auto',
          overflowY: 'hidden',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          touchAction: 'pan-x',
          overscrollBehaviorX: 'contain',
          cursor: 'grab'
        }}
      >
        {options.map(option => (
          <span
            key={option.value}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              whiteSpace: 'nowrap'
            }}
          >
            <AppointmentDatePill
              title={option.title}
              subtitle={option.reason?.trim() ? option.reason : option.subtitle}
              selected={selected === option.value}
              disabled={!enabled || !option.available}
              onClick={() => {
                if (horizontalScroll.shouldSuppressClick()) return
                if (enabled && option.available) {
                  onSelected(option.value)
                }
              }}
            />
          </span>
        ))}
      </div>
    </section>
  )
}

function AppointmentCustomerTimeGrid({
  title,
  options,
  selected,
  emptyText,
  enabled,
  onSelected
}: {
  title: string
  options: string[]
  selected: string
  emptyText: string
  enabled: boolean
  onSelected: (value: string) => void
}) {
  return (
    <section className="ndjc-appointment-customer-time-grid" style={apkAppointmentColumnStyle}>
      <h3 style={apkAppointmentSectionTitleStyle}>
        {title}
      </h3>

      {!options.length ? (
        <MutedText>{emptyText}</MutedText>
      ) : (
        <div
          style={{
            width: '100%',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 8
          }}
        >
          {options.map(option => {
            const normalized = normalizeAppointmentTimeText(option)
            const active = selected === option

            return (
              <NdjcPillButton
                key={option}
                selected={active}
                disabled={!enabled}
                onClick={() => {
                  if (enabled) {
                    onSelected(option)
                  }
                }}
              >
                {normalized}
              </NdjcPillButton>
            )
          })}
        </div>
      )}
    </section>
  )
}

function AppointmentSubmitConfirmLine({
  enabled,
  canSubmit,
  isSubmitting,
  onSubmit
}: {
  enabled: boolean
  canSubmit: boolean
  isSubmitting: boolean
  onSubmit: () => void
}) {
  const submitDisabled = !enabled || !canSubmit || isSubmitting

  return (
    <NdjcControlPillButton
      disabled={submitDisabled}
      active={!submitDisabled}
      tone="adminAction"
      fullWidth
      onClick={() => {
        if (submitDisabled) return
        onSubmit()
      }}
    >
      {isSubmitting ? 'Submitting...' : 'Submit request'}
    </NdjcControlPillButton>
  )
}

function AppointmentSubmitConfirmInfo({
  label,
  value,
  maxLines = 2
}: {
  label: string
  value: string
  maxLines?: number | null
}) {
  const cleanValue = value.trim()
  if (!cleanValue) return null

  return (
    <CustomerBookingDetailInfoLine
      label={label}
      value={cleanValue}
      maxLines={maxLines}
    />
  )
}

const NDJC_APPOINTMENT_NOTE_MAX_BYTES = 100

export function ShowcaseAppointmentsScreen({
  state,
  actions
}: {
  state: ShowcaseAppointmentsUiState
  actions: ShowcaseAppointmentsActions
}) {
  const [showSubmitConfirmDialog, setShowSubmitConfirmDialog] = React.useState(false)

  const confirmProductTitle = state.product?.title?.trim() || 'Selected item'
  const confirmTime = appointmentDetailTimeText(state.dateDraft, state.timeDraft)
  const confirmCustomer = state.nameDraft.trim() || 'Customer'
  const confirmContact = state.contactDraft.trim() || 'No contact provided'
  const confirmNote = trimToUtf8Bytes(state.noteDraft, NDJC_APPOINTMENT_NOTE_MAX_BYTES).trim()

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      {showSubmitConfirmDialog ? (
        <NdjcBaseDialog
          title="Confirm booking request"
          dismissText="Edit"
          confirmText="Confirm booking request"
          confirmEnabled={state.canSubmit && !state.isSubmitting}
          confirmLoading={state.isSubmitting}
          destructiveConfirm={false}
          onDismissRequest={() => {
            if (state.isSubmitting) return
            setShowSubmitConfirmDialog(false)
          }}
          onDismissClick={() => {
            if (state.isSubmitting) return
            setShowSubmitConfirmDialog(false)
          }}
          onConfirmClick={() => {
            if (state.isSubmitting) return

            void Promise.resolve(actions.onSubmit())
              .then(() => {
                setShowSubmitConfirmDialog(false)
              })
          }}
          textContent={
            <section
              style={{
                width: '100%',
                display: 'grid',
                gap: APK_EDIT_ITEM_UI.sectionCardGap
              }}
            >
              <p
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.body70,
                  fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
                }}
              >
                Please review your booking details before sending this request.
              </p>

              <section
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.fieldGap
                }}
              >
                {state.depositQuote?.required && state.depositQuote.amount_minor != null && (
                  <section style={{ width: '100%', display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs }}>
                    <AppointmentSubmitConfirmInfo
                      label="Deposit due now"
                      value={formatDepositAmount(state.depositQuote.amount_minor, state.depositQuote.currency) + ' ' +
                        state.depositQuote.currency.toUpperCase()}
                    />
                    <p style={{
                      margin: 0,
                      color: APK_EDIT_ITEM_UI.body55,
                      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                      fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
                    }}>
                      {state.depositQuote.cancel_notice_hours === 0
                        ? 'Full refund if canceled before the appointment.'
                        : 'Full refund if canceled at least ' + state.depositQuote.cancel_notice_hours +
                          (state.depositQuote.cancel_notice_hours === 1 ? ' hour' : ' hours') + ' before the appointment.'}
                    </p>
                  </section>
                )}
                <AppointmentSubmitConfirmInfo
                  label="Booking for"
                  value={confirmProductTitle}
                />

                <AppointmentSubmitConfirmInfo
                  label="Time"
                  value={confirmTime}
                />

                <AppointmentSubmitConfirmInfo
                  label="Customer"
                  value={confirmCustomer}
                />

                <AppointmentSubmitConfirmInfo
                  label="Contact"
                  value={confirmContact}
                />

                {confirmNote ? (
                  <AppointmentSubmitConfirmInfo
                    label="Note"
                    value={confirmNote}
                    maxLines={null}
                  />
                ) : null}
              </section>
            </section>
          }
        />
      ) : null}

      <section
        className="ndjc-appointment-form-screen"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <section
          className="ndjc-appointment-form-layer"
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            height: '100%',
            minHeight: 0,
            padding: `${APK_EDIT_ITEM_UI.topContentPadding}px ${APK_EDIT_ITEM_UI.screenPadding}px calc(${APK_EDIT_ITEM_UI.bottomContentPadding}px + env(safe-area-inset-bottom))`,
            boxSizing: 'border-box',
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain'
          }}
        >
          <section
            className="ndjc-appointment-form-root-card"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              alignSelf: 'center',
              boxSizing: 'border-box',
              borderRadius: 0,
              padding: 0,
              background: 'transparent',
              boxShadow: 'none',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <section
              className="ndjc-appointment-form-card-column"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <EditItemHeaderText
                title={'Book\nappointment'}
                subtitle="Send a booking request. The business can confirm or contact you later."
              />

              <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionBottom} />

              <EditItemSectionCard className="ndjc-appointment-form-details-card">
                <EditItemSectionTitle
                  title="Details"
                  subtitle="Fields marked * are required. Optional note can help the business understand your request."
                />

              {!state.enabled ? (
                <section
                  style={{
                    width: '100%',
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    padding: '10px 12px',
                    boxSizing: 'border-box',
                    color: NDJC_GLOBAL_UI_TOKENS.colors.warning,
                    background: NDJC_GLOBAL_UI_TOKENS.colors.warningSoft
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      color: NDJC_GLOBAL_UI_TOKENS.colors.warning,
                      fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                      fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
                    }}
                  >
                    Appointment booking is currently disabled.
                  </p>
                </section>
              ) : null}

              <AppointmentBookingProductSection
                product={state.product}
                enabled={state.enabled}
                onOpenProductDetail={actions.onOpenProductDetail}
              />

              <NdjcTextField
                value={state.nameDraft}
                onChange={actions.onNameChange}
                disabled={!state.enabled}
                label="Your name *"
                placeholder="Enter your name"
                singleLine
              />

              <NdjcTextField
                value={state.contactDraft}
                onChange={actions.onContactChange}
                disabled={!state.enabled}
                label="Phone, email, or social account *"
                placeholder="Enter phone, email, or social account"
                singleLine
              />

              <section
                style={{
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_EDIT_ITEM_UI.fieldGap
                }}
              >
                <NdjcTextField
                  value={trimToUtf8Bytes(state.noteDraft, NDJC_APPOINTMENT_NOTE_MAX_BYTES)}
                  onChange={value => actions.onNoteChange(trimToUtf8Bytes(value, NDJC_APPOINTMENT_NOTE_MAX_BYTES))}
                  disabled={!state.enabled}
                  label="Optional note"
                  placeholder="Add details for the business"
                  singleLine={false}
                  minLines={3}
                />

                <section
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: APK_EDIT_ITEM_UI.fieldGap
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0
                    }}
                  >
                    <EditItemBodySmallText>
                      Share anything the business should know before confirming. Up to 100 bytes.
                    </EditItemBodySmallText>
                  </span>

                  <span
                    style={{
                      color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
                      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                      fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {Math.min(utf8ByteLength(state.noteDraft), NDJC_APPOINTMENT_NOTE_MAX_BYTES)}/{NDJC_APPOINTMENT_NOTE_MAX_BYTES}
                  </span>
                </section>
              </section>
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionTop} />

            <EditItemSectionCard className="ndjc-appointment-form-schedule-card">
              <EditItemSectionTitle
                title="Schedule"
                subtitle="Choose an available date and time."
              />

              {state.employeeOptions !== undefined && <div>
                <NdjcSelectField label="Employee" value={state.employeeId || ''} disabled={!state.employeeOptions?.length}
                  onChange={value => actions.onEmployeeChange?.(value || null)}>
                  <option value="">{state.employeeOptions === null ? 'Loading…' : 'Any available employee'}</option>
                  {state.employeeOptions?.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                </NdjcSelectField>
                {state.employeeOptionsFailed && <MutedText>Unable to load employees. Please reopen booking to retry.</MutedText>}
                {state.employeeOptions?.length === 0 && <MutedText>No employees available for booking.</MutedText>}
              </div>}

              <AppointmentCustomerDateRow
                title="Date"
                options={state.dateOptions}
                selected={state.dateDraft}
                enabled={state.enabled}
                onSelected={actions.onDateChange}
              />

              <AppointmentCustomerTimeGrid
                title="Time"
                options={state.timeOptions}
                selected={state.timeDraft}
                emptyText={state.dateDraft.trim()
                  ? 'No available times for this date.'
                  : 'Select an available date first.'}
                enabled={state.enabled && Boolean(state.dateDraft.trim())}
                onSelected={actions.onTimeChange}
              />

              {state.bookingItemStatus === 'unavailable' && <MutedText>This service is no longer available for booking.</MutedText>}
              {state.bookingItemStatus === 'error' && (
                <>
                  <MutedText>Could not verify this service. Please retry.</MutedText>
                  {actions.onRetryBookingItem && <NdjcPillButton selected={false} onClick={actions.onRetryBookingItem}>Retry service check</NdjcPillButton>}
                </>
              )}
              {state.availabilityMessage ? (
                <MutedText>{state.availabilityMessage}</MutedText>
              ) : null}
              {state.availabilityFailed && actions.onRefreshAvailability ? (
                <NdjcPillButton selected={false} onClick={actions.onRefreshAvailability}>
                  Retry availability
                </NdjcPillButton>
              ) : null}

              {state.depositQuote?.required && state.depositQuote.amount_minor != null && <MutedText>
                Deposit · {formatDepositAmount(state.depositQuote.amount_minor, state.depositQuote.currency)} {state.depositQuote.currency.toUpperCase()}
                {state.depositQuote.available ? ' · Payment required to reserve.' : ' · Online payments are currently unavailable.'}
              </MutedText>}
              {state.depositQuote?.required && state.depositQuote.amount_minor == null && <MutedText>Booking deposit is being configured. Booking currently unavailable.</MutedText>}
              {state.depositQuoteFailed && actions.onRetryDepositQuote && <NdjcPillButton onClick={actions.onRetryDepositQuote}>
                Retry deposit details
              </NdjcPillButton>}
              {state.errorMessage ? (
                <p
                  style={{
                    margin: 0,
                    color: NDJC_GLOBAL_UI_TOKENS.colors.danger,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.errorMessage}
                </p>
              ) : null}

              {state.successMessage ? (
                <p
                  style={{
                    margin: 0,
                    color: NDJC_GLOBAL_UI_TOKENS.colors.success,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.successMessage}
                </p>
              ) : null}

              <AppointmentSubmitConfirmLine
                enabled={state.enabled}
                canSubmit={state.canSubmit}
                isSubmitting={state.isSubmitting}
                onSubmit={() => setShowSubmitConfirmDialog(true)}
              />
              </EditItemSectionCard>
            </section>
          </section>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
