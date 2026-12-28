'use client'

import { NdjcOptionChip } from '../common/showcaseOptionChip'

import { NDJC_UI_COLORS } from '../common/showcaseColorConfig'
import { NDJC_TEXT_STYLES } from '../common/showcaseTextConfig'
import React from 'react'
import type { ShowcaseAppointmentDateOption } from '@/contracts/showcase-ui'
import {
  apkAppointmentColumnStyle,
  apkAppointmentSectionTitleStyle,
  MutedText,
  normalizeAppointmentTimeText,
  AppointmentDatePill,
  useNdjcHorizontalDragScroll,
} from '../showcaseCommonComponents'

export function AppointmentDateRow({
  title,
  options,
  selected,
  enabled,
  onSelected
}: {
  title: string
  options: ShowcaseAppointmentDateOption[]
  selected: string
  enabled: boolean
  onSelected: (value: string) => void
}) {
  const horizontalScroll = useNdjcHorizontalDragScroll()

  if (!options.length) {
    return (
      <section className="ndjc-appointment-date-row" style={apkAppointmentColumnStyle}>
        <h3 style={{ ...(apkAppointmentSectionTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.sectionTitleText }}>
          {title}
        </h3>

        <MutedText>No booking dates are available.</MutedText>
      </section>
    )
  }

  return (
    <section className="ndjc-appointment-date-row" style={apkAppointmentColumnStyle}>
      <h3 style={{ ...(apkAppointmentSectionTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.sectionTitleText }}>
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

export function AppointmentTimeGrid({
  title,
  options,
  disabledOptions = [],
  selected,
  emptyText,
  enabled,
  onSelected
}: {
  title: string
  options: string[]
  disabledOptions?: string[]
  selected: string
  emptyText: string
  enabled: boolean
  onSelected: (value: string) => void
}) {
  return (
    <section className="ndjc-appointment-time-grid" style={apkAppointmentColumnStyle}>
      <h3 style={{ ...(apkAppointmentSectionTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.sectionTitleText }}>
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
            const unavailable = disabledOptions.includes(option)

            return (
              <NdjcOptionChip
                key={option}
                selected={active}
                disabled={!enabled || unavailable}
                onClick={() => {
                  if (enabled && !unavailable) {
                    onSelected(option)
                  }
                }}
              >
                {normalized}
              </NdjcOptionChip>
            )
          })}
        </div>
      )}
    </section>
  )
}
