'use client'

import { NDJC_TEXT_STYLES } from '../common/showcaseTextConfig'
import { NDJC_TEXT } from '../common/showcaseTextConfig'
import React from 'react'
import type { ShowcaseRescheduleActions, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'
import {
  EditItemSectionCard,
  EditItemSectionTitle,
  MutedText
} from '../showcaseCommonComponents'
import { AppointmentDateRow, AppointmentTimeGrid } from './showcaseBookingScheduleFields'

export function ShowcaseReschedulePanel({ state, actions, paidDeposit }: {
  state: ShowcaseRescheduleUiState | null | undefined
  actions: ShowcaseRescheduleActions
  paidDeposit: boolean
}) {
  return (
    <EditItemSectionCard className="ndjc-appointment-form-schedule-card ndjc-appointment-reschedule-section">
      <EditItemSectionTitle
        title="Schedule"
        subtitle="Choose an available date and time."
      />
      <MutedText>
        Contact the customer using the booking details or Chat before rescheduling.{paidDeposit ? ' Explain that the deposit refund deadline will change.' : ''}
      </MutedText>
      {state ? (
        <>
          <AppointmentDateRow title="Date" options={state.dateOptions} selected={state.date}
            enabled={!state.submitting} onSelected={actions.onRescheduleDateChange} />
          <AppointmentTimeGrid title="Time" options={state.timeSlots.map(slot => slot.time)}
            disabledOptions={state.timeSlots.filter(slot => !slot.available).map(slot => slot.time)} selected={state.time}
            emptyText={state.date ? 'No available times for this date.' : 'Select an available date first.'}
            enabled={!state.submitting && Boolean(state.date)} onSelected={actions.onRescheduleTimeChange} />
          {state.refundDeadlinePreview ? <p role="status" style={{ margin: 0, color: '#69747a', fontSize: NDJC_TEXT.sizes.small, lineHeight: NDJC_TEXT.lineHeights.small }}>
            {state.refundDeadlinePreview}{state.refundDeadlinePassed ? ' · This deadline has already passed.' : ''}
          </p> : null}
          {state.message ? <p role={state.failed ? 'alert' : 'status'} style={{ margin: 0 }}>{state.message}</p> : null}
          {state.failed ? <button type="button" disabled={state.submitting} onClick={actions.onRefreshReschedule} style={{ ...NDJC_TEXT_STYLES.button }}>
            Retry availability
          </button> : null}

        </>
      ) : (
        <MutedText>Loading available dates and times…</MutedText>
      )}
    </EditItemSectionCard>
  )
}
