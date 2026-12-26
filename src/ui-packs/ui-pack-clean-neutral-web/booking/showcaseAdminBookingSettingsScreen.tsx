'use client'

import React from 'react'
import { BookingDepositSettings } from './showcaseBookingDepositSettings'
import { bookingTimeZoneLabel, bookingTimeZoneOptions, initialBookingTimeZone } from '@/features/feature-showcase-web/booking/showcaseBookingTimeZoneDomain'
import { bookingReminderHourModes, isBookingReminderMode } from '@/features/feature-showcase-web/booking/showcaseBookingReminderDomain'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground, NdjcSnackbarHost, NdjcTimePicker, NdjcTextField, NdjcSelectField, NdjcToggleRow,
  NdjcPillButton, NdjcControlPillButton, EditItemSectionTitle, EditItemSectionCard, EditItemBodySmallText, EditItemHeaderText,
  normalizeAppointmentTimeText, splitAppointmentAvailableHours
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
  const [saving, setSaving] = React.useState(false)
  const savingRef = React.useRef(false)
  const settingsLocked = Boolean(saving || state.settingsSubmitting || state.settingsReadOnly)
  const initialDraft = () => ({
    enabled: state.enabled,
    bookingWindowDays: state.bookingWindowDays,
    availableHoursText: state.availableHoursText,
    breakEnabled: Boolean(state.breakStartTime && state.breakEndTime),
    breakStartTime: state.breakStartTime || '12:00',
    breakEndTime: state.breakEndTime || '13:00',
    slotIntervalMinutes: state.slotIntervalMinutes,
    closedDays: state.closedDays,
    minimumNotice: state.minimumNotice,
    defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
    storeTimeZone: initialBookingTimeZone(state.storeTimeZone, state.deviceBookingTimeZone),
    employeeBookingEnabled: state.employeeBookingEnabled ?? false,
    reminderMode: state.reminderMode ?? 'off' as const
  })
  const [bookingSettingsDraft, setBookingSettingsDraft] = React.useState(initialDraft)
  const dirty = React.useRef(false)
  const zoneEdited = React.useRef(false)
  const [zonePickerOpen, setZonePickerOpen] = React.useState(false)
  const [zoneSearch, setZoneSearch] = React.useState('')
  React.useEffect(() => {
    if (!dirty.current) setBookingSettingsDraft(initialDraft())
  }, [state.enabled, state.bookingWindowDays, state.availableHoursText, state.slotIntervalMinutes,
    state.breakStartTime, state.breakEndTime, state.closedDays.join(','), state.minimumNotice, state.defaultDurationMinutes, state.storeTimeZone,
    state.employeeBookingEnabled, state.reminderMode, state.deviceBookingTimeZone])
  React.useEffect(() => {
    if (!zoneEdited.current) {
      setBookingSettingsDraft(current => ({ ...current, storeTimeZone: initialBookingTimeZone(state.storeTimeZone, state.deviceBookingTimeZone) }))
    }
  }, [state.storeTimeZone, state.deviceBookingTimeZone])

  function updateBookingSettingsDraft(patch: Partial<typeof bookingSettingsDraft>) {
    dirty.current = true
    if (patch.storeTimeZone !== undefined) zoneEdited.current = true
    setBookingSettingsDraft(current => ({ ...current, ...patch }))
  }
  function toggleBookingClosedDayDraft(day: string) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const selected = bookingSettingsDraft.closedDays
    updateBookingSettingsDraft({ closedDays: days.filter(d =>
      d === day ? !selected.includes(d) : selected.includes(d)) })
  }
  const [availableHoursStart, availableHoursEnd] = splitAppointmentAvailableHours(bookingSettingsDraft.availableHoursText)
  async function saveSettings() {
    if (settingsLocked || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const { breakEnabled, ...draft } = bookingSettingsDraft
      const input = { ...draft, breakStartTime: breakEnabled ? draft.breakStartTime : null,
        breakEndTime: breakEnabled ? draft.breakEndTime : null }
      if (actions.onSaveAllBookingSettings) {
        const result = await actions.onSaveAllBookingSettings(input, dirty.current || !state.storeTimeZone)
        if (result.bookingSaved) { dirty.current = false; zoneEdited.current = false }
      } else {
        const saved = await actions.onSettingsSave(input)
        if (saved !== false) { dirty.current = false; zoneEdited.current = false }
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
    <section style={{ height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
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
                  <BookingSettingLabel>Store time zone</BookingSettingLabel>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <EditItemBodySmallText>{bookingSettingsDraft.storeTimeZone
                      ? bookingTimeZoneLabel(bookingSettingsDraft.storeTimeZone) : 'Choose a time zone'}</EditItemBodySmallText>
                    <NdjcPillButton disabled={settingsLocked} onClick={() => {
                      setZonePickerOpen(open => !open)
                      setZoneSearch('')
                    }}>{zonePickerOpen ? 'Close' : 'Change'}</NdjcPillButton>
                  </div>
                  <EditItemBodySmallText>{!state.storeTimeZone
                    ? 'Confirm the suggested time zone when you save settings.'
                    : 'Appointments and reminders use the store time zone.'}</EditItemBodySmallText>
                  {zonePickerOpen && <>
                    {state.deviceBookingTimeZone && <NdjcPillButton disabled={settingsLocked} onClick={() => {
                      updateBookingSettingsDraft({ storeTimeZone: state.deviceBookingTimeZone || '' })
                      setZonePickerOpen(false)
                      setZoneSearch('')
                    }}>Use device time zone</NdjcPillButton>}
                    <NdjcTextField label="Search city or time zone" value={zoneSearch} disabled={settingsLocked}
                      placeholder="e.g. Boston" onChange={setZoneSearch} />
                    <NdjcSelectField label="Time zone" value={bookingSettingsDraft.storeTimeZone}
                      disabled={settingsLocked} onChange={storeTimeZone => {
                        if (!storeTimeZone) return
                        updateBookingSettingsDraft({ storeTimeZone })
                        setZonePickerOpen(false)
                        setZoneSearch('')
                      }}>
                      <option value="">Select a time zone</option>
                      {bookingTimeZoneOptions(zoneSearch, bookingSettingsDraft.storeTimeZone, state.deviceBookingTimeZone)
                        .map(zone => <option key={zone} value={zone}>{bookingTimeZoneLabel(zone)}</option>)}
                    </NdjcSelectField>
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
                  <BookingSettingLabel>Available hours</BookingSettingLabel>

                  <section
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))',
                      gap: 12
                    }}
                  >
                    <NdjcTimePicker label="Start" disabled={settingsLocked}
                      value={normalizeAppointmentTimeText(availableHoursStart)}
                      onChange={start => updateBookingSettingsDraft({
                        availableHoursText: `${start} - ${normalizeAppointmentTimeText(availableHoursEnd)}`
                      })} />
                    <NdjcTimePicker label="End" disabled={settingsLocked}
                      value={normalizeAppointmentTimeText(availableHoursEnd)}
                      onChange={end => updateBookingSettingsDraft({
                        availableHoursText: `${normalizeAppointmentTimeText(availableHoursStart)} - ${end}`
                      })} />
                  </section>
                </section>

                <section className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}>
                  <NdjcToggleRow label="Store break" checked={bookingSettingsDraft.breakEnabled}
                    enabled={!settingsLocked} onCheckedChange={breakEnabled => updateBookingSettingsDraft({ breakEnabled })} />
                  {bookingSettingsDraft.breakEnabled && <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: 12 }}>
                      <NdjcTimePicker label="Break starts" disabled={settingsLocked} value={bookingSettingsDraft.breakStartTime}
                        onChange={breakStartTime => updateBookingSettingsDraft({ breakStartTime })} />
                      <NdjcTimePicker label="Break ends" disabled={settingsLocked} value={bookingSettingsDraft.breakEndTime}
                        onChange={breakEndTime => updateBookingSettingsDraft({ breakEndTime })} />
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
                          toggleBookingClosedDayDraft(day)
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
          {actions.depositSettings && <BookingDepositSettings settings={actions.depositSettings} readOnly={settingsLocked} bookingEnabled={bookingSettingsDraft.enabled} />}
                <NdjcControlPillButton
                  disabled={settingsLocked}
                  isLoading={saving || state.settingsSubmitting}
                  active={!settingsLocked}
                  tone="adminAction"
                  fullWidth
                  onClick={() => void saveSettings()}
                >
                  {saving || state.settingsSubmitting ? 'Saving...' : 'Save settings'}
                </NdjcControlPillButton>
        </section>

      </section>
    </section>
    <NdjcSnackbarHost message={state.statusMessage} />
  </NdjcUnifiedBackground>
}
