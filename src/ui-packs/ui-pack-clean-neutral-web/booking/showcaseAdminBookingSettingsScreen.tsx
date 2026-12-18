'use client'

import React from 'react'
import { BookingDepositSettings } from './showcaseBookingDepositSettings'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import {
  APK_EDIT_ITEM_UI, APK_FILTER_UI, NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground, NdjcSnackbarHost, NdjcFilterBottomSheet, NdjcToggleRow,
  NdjcPillButton, NdjcControlPillButton, EditItemSectionTitle, EditItemSectionCard,
  normalizeAppointmentTimeText, splitAppointmentAvailableHours, appointmentTimeOptions
} from '../showcaseCommonComponents'

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return <EditItemSectionCard>
    <section style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
      <EditItemSectionTitle title={title} />
      {children}
    </section>
  </EditItemSectionCard>
}

export function ShowcaseAdminBookingSettings({ state, actions }: {
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
}) {
  const initialDraft = () => ({
    enabled: state.enabled,
    bookingWindowDays: state.bookingWindowDays,
    availableHoursText: state.availableHoursText,
    slotIntervalMinutes: state.slotIntervalMinutes,
    closedDays: state.closedDays,
    minimumNotice: state.minimumNotice,
    defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
    storeTimeZone: state.storeTimeZone || 'UTC',
    employeeBookingEnabled: state.employeeBookingEnabled ?? false,
    reminderMode: state.reminderMode ?? 'off' as const
  })
  const [bookingSettingsDraft, setBookingSettingsDraft] = React.useState(initialDraft)
  const dirty = React.useRef(false)
  const [editingAvailableTimeTarget, setEditingAvailableTimeTarget] = React.useState<'start' | 'end' | null>(null)
  const [pendingAvailableTimeValue, setPendingAvailableTimeValue] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!dirty.current) setBookingSettingsDraft(initialDraft())
  }, [state.enabled, state.bookingWindowDays, state.availableHoursText, state.slotIntervalMinutes,
    state.closedDays.join(','), state.minimumNotice, state.defaultDurationMinutes, state.storeTimeZone,
    state.employeeBookingEnabled, state.reminderMode])

  function updateBookingSettingsDraft(patch: Partial<typeof bookingSettingsDraft>) {
    dirty.current = true
    setBookingSettingsDraft(current => ({ ...current, ...patch }))
  }
  function toggleBookingClosedDayDraft(day: string) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const selected = bookingSettingsDraft.closedDays
    updateBookingSettingsDraft({ closedDays: days.filter(d =>
      d === day ? !selected.includes(d) : selected.includes(d)) })
  }
  const [availableHoursStart, availableHoursEnd] = splitAppointmentAvailableHours(bookingSettingsDraft.availableHoursText)
  const bookingSettingsSheetInnerPaddingX = 0
  const bookingSettingsSheetTitlePaddingX = APK_EDIT_ITEM_UI.screenPadding
  async function saveSettings() {
    if (state.settingsSubmitting) return
    const saved = await actions.onSettingsSave({ ...bookingSettingsDraft })
    if (saved !== false) dirty.current = false
  }

  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
        margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
        <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
          fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight }}>Booking settings</h1>
        <section className="ndjc-admin-booking-settings-content" style={{ width: '100%', display: 'grid',
          gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
          {actions.paymentAction && <BookingDepositSettings action={actions.paymentAction} />}
          <SettingsGroup title="Basic settings">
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
                      updateBookingSettingsDraft({ enabled: nextEnabled })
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

          </SettingsGroup>
          <SettingsGroup title="Booking time">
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

          </SettingsGroup>
          <SettingsGroup title="Booking restrictions">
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

          </SettingsGroup>
          <SettingsGroup title="Reminders">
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

          </SettingsGroup>
                <NdjcControlPillButton
                  disabled={state.settingsSubmitting}
                  active={!state.settingsSubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => void saveSettings()}
                >
                  {state.settingsSubmitting ? 'Saving...' : 'Save settings'}
                </NdjcControlPillButton>
        </section>

      </section>
    </section>
    <NdjcSnackbarHost message={state.statusMessage} />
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
  </NdjcUnifiedBackground>
}
