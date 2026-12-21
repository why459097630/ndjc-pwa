'use client'

import React from 'react'
import { BookingDepositSettings } from './showcaseBookingDepositSettings'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import {
  APK_EDIT_ITEM_UI, APK_FILTER_UI, NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground, NdjcSnackbarHost, NdjcTimePicker, NdjcTextField, NdjcToggleRow,
  NdjcPillButton, NdjcControlPillButton, EditItemSectionTitle, EditItemSectionCard, EditItemBodySmallText,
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
  async function saveSettings() {
    if (settingsLocked || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      if (actions.onSaveAllBookingSettings) {
        const result = await actions.onSaveAllBookingSettings({ ...bookingSettingsDraft }, dirty.current)
        if (result.bookingSaved) dirty.current = false
      } else {
        const saved = await actions.onSettingsSave({ ...bookingSettingsDraft })
        if (saved !== false) dirty.current = false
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
        <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
          fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight }}>Booking settings</h1>
        <section className="ndjc-admin-booking-settings-content" style={{ width: '100%', display: 'grid',
          gap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionToSection }}>
          {actions.depositSettings && <BookingDepositSettings settings={actions.depositSettings} readOnly={settingsLocked} />}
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
                    labelNode={<EditItemSectionTitle title="Appointment booking" subtitle="Allow customers to book appointments online." />}
                    checked={bookingSettingsDraft.enabled}
                    enabled={!settingsLocked}
                    onCheckedChange={nextEnabled => {
                      updateBookingSettingsDraft({ enabled: nextEnabled })
                    }}
                  />
                </section>

                <NdjcToggleRow
                  label="Employee booking"
                  labelNode={<EditItemSectionTitle title="Employee booking" subtitle="Let customers book with eligible employees." />}
                  checked={bookingSettingsDraft.employeeBookingEnabled}
                  enabled={!settingsLocked}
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
                  <EditItemSectionTitle title="Booking window" subtitle="Choose how many days ahead customers can book." />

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
                        disabled={settingsLocked}
                        onClick={() => {
                          if (settingsLocked) return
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
                  <EditItemSectionTitle title="Available hour" subtitle="Set the store’s daily booking hours." />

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

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Default service duration" subtitle="Used when a service has no custom duration." />
                  <section style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {Array.from(new Set([15, 30, 45, 60, 90, 120, bookingSettingsDraft.defaultDurationMinutes]))
                      .sort((a, b) => a - b).map(minutes => (
                        <NdjcPillButton
                          key={minutes}
                          selected={bookingSettingsDraft.defaultDurationMinutes === minutes}
                          disabled={settingsLocked}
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
                  <EditItemSectionTitle title="Slot interval" subtitle="Set how often booking start times are offered." />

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

          </SettingsGroup>
          <SettingsGroup title="Booking restrictions">
                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{ width: '100%', display: 'grid', gap: APK_EDIT_ITEM_UI.labelGap }}
                >
                  <EditItemSectionTitle title="Store time zone" />
                  <NdjcTextField label="Store time zone" hideLabel
                    value={bookingSettingsDraft.storeTimeZone}
                    disabled={settingsLocked}
                    placeholder="America/New_York"
                    onChange={storeTimeZone => updateBookingSettingsDraft({ storeTimeZone })}
                  />
                  <EditItemBodySmallText>Use an IANA time zone, such as America/New_York.</EditItemBodySmallText>
                </section>

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Closed days" subtitle="Select days when online bookings are unavailable." />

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

                <section
                  className="ndjc-admin-booking-settings-section"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.labelGap
                  }}
                >
                  <EditItemSectionTitle title="Minimum notice" subtitle="How far in advance customers must book." />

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
                        disabled={settingsLocked}
                        onClick={() => {
                          if (settingsLocked) return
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
                  <EditItemSectionTitle title="Booking reminders" subtitle="Choose when to send appointment reminders." />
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
                        disabled={settingsLocked}
                        onClick={() => updateBookingSettingsDraft({ reminderMode: mode })}
                      >
                        {label}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>

          </SettingsGroup>
                <NdjcControlPillButton
                  disabled={settingsLocked}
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
