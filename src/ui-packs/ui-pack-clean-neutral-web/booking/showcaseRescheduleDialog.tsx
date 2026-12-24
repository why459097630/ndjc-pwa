'use client'

import React from 'react'
import type { ShowcaseRescheduleActions, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'
import {
  EditItemSectionCard,
  EditItemSectionTitle,
  NdjcControlPillButton,
  MutedText
} from '../showcaseCommonComponents'
import { AppointmentDateRow, AppointmentTimeGrid } from './showcaseBookingScheduleFields'

export function ShowcaseReschedulePanel({ state, actions, originalDate, originalTime }: {
  state: ShowcaseRescheduleUiState | null | undefined
  actions: ShowcaseRescheduleActions
  originalDate: string
  originalTime: string
}) {
  const canSubmit = Boolean(
    state && state.date && state.time && state.timeOptions.includes(state.time) &&
    (state.date !== originalDate || state.time !== originalTime) && !state.submitting
  )
  return (
    <EditItemSectionCard className="ndjc-appointment-form-schedule-card ndjc-appointment-reschedule-section">
      <EditItemSectionTitle
        title="Schedule"
        subtitle="Choose an available date and time."
      />
      <MutedText>
        Contact the customer using the booking details or PWA chat before rescheduling. Explain that the deposit refund deadline will change.
      </MutedText>
      {state ? (
        <>
          <AppointmentDateRow title="Date" options={state.dateOptions} selected={state.date}
            enabled={!state.submitting} onSelected={actions.onRescheduleDateChange} />
          <AppointmentTimeGrid title="Time" options={state.timeOptions} selected={state.time}
            emptyText={state.date ? 'No available times for this date.' : 'Select an available date first.'}
            enabled={!state.submitting && Boolean(state.date)} onSelected={actions.onRescheduleTimeChange} />
          {state.refundDeadlinePreview ? <p role="status" style={{ margin: 0, color: '#69747a', fontSize: 12, lineHeight: 1.4 }}>
            {state.refundDeadlinePreview}{state.refundDeadlinePassed ? ' · This deadline has already passed.' : ''}
          </p> : null}
          {state.message ? <p role={state.failed ? 'alert' : 'status'} style={{ margin: 0 }}>{state.message}</p> : null}
          {state.failed ? <button type="button" disabled={state.submitting} onClick={actions.onRefreshReschedule}>
            Retry availability
          </button> : null}
          <NdjcControlPillButton active tone="adminAction" fullWidth disabled={!canSubmit}
            isLoading={state.submitting} onClick={() => { void actions.onSubmitReschedule() }}>
            Save new time
          </NdjcControlPillButton>
        </>
      ) : (
        <MutedText>Loading available dates and times…</MutedText>
      )}
    </EditItemSectionCard>
  )
}
