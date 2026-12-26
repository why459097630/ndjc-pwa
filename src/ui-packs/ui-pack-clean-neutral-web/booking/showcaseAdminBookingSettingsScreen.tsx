'use client'

import React from 'react'
import { BookingSettingsField } from './showcaseBookingSettingsField'
import { BookingDepositSettings } from './showcaseBookingDepositSettings'
import { bookingTimeZoneLabel, bookingTimeZoneOptions } from '@/features/feature-showcase-web/booking/showcaseBookingTimeZoneDomain'
import { bookingReminderHourModes, isBookingReminderMode } from '@/features/feature-showcase-web/booking/showcaseBookingReminderDomain'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState, ShowcaseBookingSettingsEditor } from '@/contracts/showcase-ui'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground, NdjcSnackbarHost, NdjcTimePicker, NdjcSelectField, NdjcToggleRow,
  NdjcPillButton, NdjcControlPillButton, EditItemSectionTitle, EditItemSectionCard, EditItemBodySmallText, EditItemHeaderText,
  NdjcBaseDialog, normalizeAppointmentTimeText, splitAppointmentAvailableHours
} from '../showcaseCommonComponents'

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return <EditItemSectionCard>
    <section style={{ width: '100%', display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent }}>
      <EditItemSectionTitle title={title} />
      <div style={{ display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField }}>{children}</div>
    </section>
  </EditItemSectionCard>
}

function BookingSettingLabel({ children }: { children: React.ReactNode }) {
  return <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontSize: APK_EDIT_ITEM_UI.labelFontSize,
    lineHeight: APK_EDIT_ITEM_UI.labelLineHeight, fontWeight: APK_EDIT_ITEM_UI.labelFontWeight }}>{children}</span>
}

export function ShowcaseAdminBookingSettings({ state, actions }: {
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
}) {
  if (!actions.bookingSettingsEditor) return null
  return <BookingSettingsContent state={state} actions={actions} editor={actions.bookingSettingsEditor} />
}

function BookingSettingsContent({ state, actions, editor }: {
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
  editor: ShowcaseBookingSettingsEditor
}) {
  const { draft: bookingSettingsDraft, update: updateBookingSettingsDraft, saving } = editor
  const settingsLocked = Boolean(saving || state.settingsSubmitting || state.settingsReadOnly)
  const issue = editor.validationAttempt ? editor.issue : null
  const contentRef = React.useRef<HTMLElement>(null)
  const issueRef = React.useRef(issue)
  issueRef.current = issue
  React.useEffect(() => {
    if (!editor.validationAttempt || !issueRef.current) return
    const scroller = contentRef.current
    const target = scroller?.querySelector<HTMLElement>('[data-booking-field="' + issueRef.current.field + '"]')
    if (!scroller || !target) return
    const bounds = scroller.getBoundingClientRect()
    const field = target.getBoundingClientRect()
    const top = scroller.scrollTop + field.top - bounds.top - (scroller.clientHeight - field.height) / 2
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [editor.validationAttempt])
  const timeZoneOptions = React.useMemo(
    () => bookingTimeZoneOptions(bookingSettingsDraft.storeTimeZone, state.deviceBookingTimeZone),
    [bookingSettingsDraft.storeTimeZone, state.deviceBookingTimeZone]
  )
  const [availableHoursStart, availableHoursEnd] = splitAppointmentAvailableHours(bookingSettingsDraft.availableHoursText)

  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section ref={contentRef} style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
      padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_EDIT_ITEM_UI.screenPadding}px + env(safe-area-inset-bottom))` }}>
      <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
        margin: '0 auto', display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection }}>
        <EditItemHeaderText title="Booking settings" subtitle="Manage online booking rules, availability, and deposits." />
        <section className="ndjc-admin-booking-settings-content" style={{ width: '100%', display: 'grid',
          gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionToSection + 8 }}>
          <SettingsGroup title="General">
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
                    checked={bookingSettingsDraft.enabled}
                    enabled={!settingsLocked}
                    onCheckedChange={nextEnabled => {
                      updateBookingSettingsDraft({ enabled: nextEnabled })
                      if (!nextEnabled) actions.depositSettings?.setEnabled(false)
                    }}
                  />
                </section>

                <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}>
                <NdjcToggleRow
                  label="Employee booking"
                  checked={bookingSettingsDraft.employeeBookingEnabled}
                  enabled={!settingsLocked}
                  onCheckedChange={value => updateBookingSettingsDraft({ employeeBookingEnabled: value })}
                />
                </section>

          </SettingsGroup>
          <SettingsGroup title="Availability">
                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}
                >
                  <BookingSettingsField field="zone" issue={issue}>
                  <NdjcSelectField label="Store time zone" required isError={issue?.field === 'zone'} value={bookingSettingsDraft.storeTimeZone}
                    disabled={settingsLocked} onChange={storeTimeZone => {
                      if (storeTimeZone) updateBookingSettingsDraft({ storeTimeZone })
                    }}>
                    {!bookingSettingsDraft.storeTimeZone && <option value="">Select a time zone</option>}
                    {timeZoneOptions.map(zone => <option key={zone} value={zone}>{bookingTimeZoneLabel(zone)}</option>)}
                  </NdjcSelectField>
                  </BookingSettingsField>
                  <NdjcControlPillButton tone="adminSecondary" fullWidth
                    disabled={settingsLocked || !state.deviceBookingTimeZone} onClick={() => {
                      if (state.deviceBookingTimeZone) updateBookingSettingsDraft({ storeTimeZone: state.deviceBookingTimeZone })
                    }}>Use device time zone</NdjcControlPillButton>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <BookingSettingLabel>Available hours</BookingSettingLabel>

                  <section
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))',
                      gap: 12
                    }}
                  >
                    <BookingSettingsField field="hoursStart" issue={issue}>
                    <NdjcTimePicker label="Start" required isError={issue?.field === 'hoursStart'} disabled={settingsLocked}
                      value={normalizeAppointmentTimeText(availableHoursStart)}
                      onChange={start => updateBookingSettingsDraft({
                        availableHoursText: `${start} - ${normalizeAppointmentTimeText(availableHoursEnd)}`
                      })} />
                    </BookingSettingsField>
                    <BookingSettingsField field="hoursEnd" issue={issue}>
                    <NdjcTimePicker label="End" required isError={issue?.field === 'hoursEnd'} disabled={settingsLocked}
                      value={normalizeAppointmentTimeText(availableHoursEnd)}
                      onChange={end => updateBookingSettingsDraft({
                        availableHoursText: `${normalizeAppointmentTimeText(availableHoursStart)} - ${end}`
                      })} />
                    </BookingSettingsField>
                  </section>
                </section>

                <section className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}>
                  <NdjcToggleRow label="Store break" checked={bookingSettingsDraft.breakEnabled}
                    enabled={!settingsLocked} onCheckedChange={breakEnabled => updateBookingSettingsDraft({ breakEnabled })} />
                  {bookingSettingsDraft.breakEnabled && <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: 12 }}>
                      <BookingSettingsField field="breakStart" issue={issue}>
                      <NdjcTimePicker label="Break starts" required isError={issue?.field === 'breakStart'} disabled={settingsLocked} value={bookingSettingsDraft.breakStartTime}
                        onChange={breakStartTime => updateBookingSettingsDraft({ breakStartTime })} />
                      </BookingSettingsField>
                      <BookingSettingsField field="breakEnd" issue={issue}>
                      <NdjcTimePicker label="Break ends" required isError={issue?.field === 'breakEnd'} disabled={settingsLocked} value={bookingSettingsDraft.breakEndTime}
                        onChange={breakEndTime => updateBookingSettingsDraft({ breakEndTime })} />
                      </BookingSettingsField>
                    </div>
                    <EditItemBodySmallText>Bookings cannot overlap this break for any employee.</EditItemBodySmallText>
                  </>}
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <BookingSettingLabel>Closed days</BookingSettingLabel>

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
                        disabled={settingsLocked}
                        onClick={() => {
                          if (settingsLocked) return
                          editor.toggleClosedDay(day)
                        }}
                      >
                        {day}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>
          </SettingsGroup>
          <SettingsGroup title="Booking rules">
                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <NdjcSelectField label="Booking window" value={String(bookingSettingsDraft.bookingWindowDays)}
                    disabled={settingsLocked} onChange={value => updateBookingSettingsDraft({ bookingWindowDays: Number(value) })}>
                    {[1, 2, 3, 4, 5, 6, 7].map(days => <option key={days} value={days}>{days === 1 ? '1 day' : `${days} days`}</option>)}
                  </NdjcSelectField>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <NdjcSelectField label="Default service duration" value={String(bookingSettingsDraft.defaultDurationMinutes)}
                    disabled={settingsLocked} onChange={value => updateBookingSettingsDraft({ defaultDurationMinutes: Number(value) })}>
                    {Array.from(new Set([15, 30, 45, 60, 90, 120, bookingSettingsDraft.defaultDurationMinutes]))
                      .sort((a, b) => a - b).map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
                  </NdjcSelectField>
                  <EditItemBodySmallText>Used when a service has no custom duration.</EditItemBodySmallText>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <BookingSettingLabel>Slot interval</BookingSettingLabel>

                  <section
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    {[30, 60, 90, 120].map(minutes => (
                      <NdjcPillButton
                        key={minutes}
                        selected={bookingSettingsDraft.slotIntervalMinutes === minutes}
                        disabled={settingsLocked}
                        onClick={() => {
                          if (settingsLocked) return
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
                  <NdjcSelectField label="Minimum notice" value={bookingSettingsDraft.minimumNotice}
                    disabled={settingsLocked} onChange={value => updateBookingSettingsDraft({ minimumNotice: value })}>
                    {['No notice', '1 hour', '2 hours', '6 hours', '12 hours', '1 day', '2 days', '3 days']
                      .map(notice => <option key={notice} value={notice}>{notice}</option>)}
                  </NdjcSelectField>
                  <EditItemBodySmallText>How far in advance customers must book.</EditItemBodySmallText>
                </section>
          </SettingsGroup>
          <SettingsGroup title="Reminders">
                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}
                >
                  <NdjcSelectField label="Booking reminders" value={bookingSettingsDraft.reminderMode}
                    disabled={settingsLocked} onChange={mode => {
                      if (isBookingReminderMode(mode)) updateBookingSettingsDraft({ reminderMode: mode })
                    }}>
                    <option value="off">Off</option>
                    {bookingReminderHourModes.map((mode, index) => (
                      <option key={mode} value={mode}>{index + 1} {index === 0 ? 'hour' : 'hours'} before</option>
                    ))}
                    {bookingSettingsDraft.reminderMode === 'both' && <option value="both">1 and 24 hours before (legacy)</option>}
                  </NdjcSelectField>
                </section>

          </SettingsGroup>
          {actions.depositSettings && <BookingDepositSettings settings={actions.depositSettings} readOnly={settingsLocked}
            bookingEnabled={bookingSettingsDraft.enabled} issue={issue} />}
                <NdjcControlPillButton
                  disabled={settingsLocked}
                  isLoading={saving || state.settingsSubmitting}
                  active={!settingsLocked}
                  tone="adminAction"
                  fullWidth
                  onClick={() => void editor.save()}
                >
                  {saving || state.settingsSubmitting ? 'Saving...' : 'Save settings'}
                </NdjcControlPillButton>
        </section>

      </section>
    </section>
    <NdjcSnackbarHost message={state.statusMessage} />
    {editor.pendingExit && <NdjcBaseDialog title="Discard unsaved changes?"
      message="You have unsaved booking settings. Leave this page and discard them?"
      confirmText="Discard" dismissText="Stay" destructiveConfirm
      onConfirmClick={actions.onConfirmBookingSettingsExit} onDismissClick={editor.cancelExit}
      onDismissRequest={editor.cancelExit} />}
  </NdjcUnifiedBackground>
}
