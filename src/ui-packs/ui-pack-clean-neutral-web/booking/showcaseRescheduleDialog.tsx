'use client'

import React from 'react'
import type { ShowcaseRescheduleActions, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'
import { NdjcBaseDialog } from '../showcaseCommonComponents'
import { AppointmentDateRow, AppointmentTimeGrid } from './showcaseBookingScheduleFields'
import { NDJC_GLOBAL_UI_TOKENS } from '../common/showcaseTokens'

export function ShowcaseRescheduleDialog({ state, actions }: {
  state: ShowcaseRescheduleUiState | null | undefined
  actions: ShowcaseRescheduleActions
}) {
  if (!state) return null

  const canSubmit = Boolean(state.date && state.time && state.timeOptions.includes(state.time))
  return (
    <NdjcBaseDialog
      title="Reschedule booking"
      confirmText="Save new time"
      cancelText="Cancel"
      confirmEnabled={canSubmit}
      confirmLoading={state.submitting}
      onConfirm={() => { void actions.onSubmitReschedule() }}
      onCancel={actions.onCloseReschedule}
      onDismissRequest={actions.onCloseReschedule}
    >
      <section style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: 12 }}>
          Contact the customer using the booking details or PWA chat and get their agreement before saving.
          If a deposit was paid, explain that the refund deadline will change.
        </p>
        <AppointmentDateRow title="Date" options={state.dateOptions} selected={state.date}
          enabled={!state.submitting} onSelected={actions.onRescheduleDateChange} />
        <AppointmentTimeGrid title="Available times" options={state.timeOptions} selected={state.time}
          emptyText={state.date ? 'No available times for this date.' : 'Select an available date first.'}
          enabled={!state.submitting && Boolean(state.date)} onSelected={actions.onRescheduleTimeChange} />
        {state.refundDeadlinePreview && <p role="status" style={{ margin: 0, fontSize: 12, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}>
          {state.refundDeadlinePreview}{state.refundDeadlinePassed ? ' · This deadline has already passed.' : ''}
        </p>}
        {state.message ? <p role="status">{state.message}</p> : null}
        {state.failed ? (
          <button type="button" disabled={state.submitting} onClick={actions.onRefreshReschedule}>
            Retry availability
          </button>
        ) : null}
      </section>
    </NdjcBaseDialog>
  )
}
