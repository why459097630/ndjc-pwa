'use client'

import React from 'react'
import type { CloudRenewalActions, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton, NdjcPrimaryActionButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText
} from '../showcaseCommonComponents'

const { colors, components, rhythm, spacing, shadow } = NDJC_GLOBAL_UI_TOKENS

const surfaceStyle: React.CSSProperties = {
  width: '100%', minWidth: 0, boxSizing: 'border-box', display: 'grid',
  gap: rhythm.sectionTitleToContent,
  padding: `${components.card.paddingTop}px ${components.card.paddingX}px ${components.card.paddingBottom}px`,
  borderRadius: components.card.radius, background: colors.cardBackground, boxShadow: shadow.card
}

function StatusValue({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between',
      gap: spacing.sm }}>
      <EditItemBodySmallText>{label}</EditItemBodySmallText>
      <span style={{ color: colors.textStrong, fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
        lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight, fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  )
}

function RenewalBadge({ children, positive = false }: { children: React.ReactNode; positive?: boolean }) {
  return <span style={{
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    padding: `${spacing.xxs}px ${components.badge.paddingX}px`, borderRadius: components.badge.radius,
    background: positive ? colors.successSoft : colors.brandSoft,
    color: positive ? colors.success : colors.brandStrong,
    fontSize: components.badge.fontSize, fontWeight: components.badge.fontWeight, lineHeight: 1.25
  }}>{children}</span>
}

export function ShowcaseCloudRenewal({ state, actions }: { state: CloudRenewalUiState; actions: CloudRenewalActions }) {
  return (
    <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
      <section style={{
        width: '100%', height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`
      }}>
        <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: rhythm.sectionToSection }}>
          <EditItemHeaderText title="Cloud renewal" subtitle="Extend cloud service for this customer hub." />

          <section style={surfaceStyle} aria-label="Current cloud service">
            <EditItemSectionTitle title="Current cloud service" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm }}>
              {state.remainingLabel && <strong style={{ color: colors.textStrong,
                fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing }}>{state.remainingLabel}</strong>}
              {state.statusLabel !== '—' && <RenewalBadge positive={state.statusLabel === 'Cloud Active'}>{state.statusLabel}</RenewalBadge>}
            </div>
            <div style={{ display: 'grid', gap: rhythm.fieldToHelper }}>
              <StatusValue label="Current expiry" value={state.currentEndLabel} />
              {state.deleteAtLabel !== '—' && <StatusValue label="Scheduled deletion" value={state.deleteAtLabel} />}
            </div>
            <div style={{ borderTop: `1px solid ${colors.divider}`, paddingTop: spacing.lg }}>
              <StatusValue label="Customer hub" value={state.storeId} />
            </div>
          </section>

          {(state.availability === 'scheduled' || state.availability === 'payment') && <EditItemSectionCard>
            <EditItemSectionTitle title="Choose renewal period" subtitle="Choose how long to extend this hub’s cloud service." />
            {state.refreshingPrices && <EditItemBodySmallText>
              {state.hasPrices ? 'Updating prices…' : 'Loading renewal prices…'}
            </EditItemBodySmallText>}
            {state.options.length > 0 && <div role="radiogroup" aria-label="Renewal period" style={{ display: 'grid', gap: spacing.md }}>
              {state.options.map(option => {
                const selected = state.selected === option.id
                return <label key={option.id} style={{
                  display: 'flex', alignItems: 'center', gap: spacing.lg, padding: `${spacing.lg}px ${spacing.xl}px`,
                  border: `1px solid ${selected ? colors.brandStrong : colors.border}`,
                  borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                  background: selected ? colors.brandSoft : colors.cardBackground,
                  color: colors.textStrong, cursor: state.busy || state.hasPending ? 'default' : 'pointer',
                  transition: `background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, border-color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`
                }}>
                  <input type="radio" name="renewal-period" checked={selected}
                    disabled={state.busy || state.hasPending} onChange={() => actions.onSelect(option.id)}
                    style={{ margin: 0, flexShrink: 0, accentColor: colors.brandStrong }} />
                  <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: spacing.xxs }}>
                    <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.xs }}>
                      <strong style={{ fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize }}>{option.label} renewal</strong>
                      <strong style={{ fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize }}>{option.priceLabel}</strong>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm,
                      color: colors.textMuted, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize }}>
                      {option.dailyPriceLabel}
                      {option.isBestValue && <RenewalBadge>Best value</RenewalBadge>}
                    </span>
                  </span>
                </label>
              })}
            </div>}
          </EditItemSectionCard>}

          {(state.availability === 'scheduled' || state.availability === 'payment') && state.options.length > 0 && <section style={surfaceStyle} aria-label="After this renewal">
            <EditItemSectionTitle title="After this renewal" />
            <StatusValue label="Renewal start" value={state.renewalStartLabel} />
            <StatusValue label="Estimated new expiry" value={state.estimatedEndLabel} />
            {state.renewalBasisText && <EditItemBodySmallText>{state.renewalBasisText}</EditItemBodySmallText>}
          </section>}

          <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
            {state.error && <p role="alert" style={{ margin: 0, color: APK_EDIT_ITEM_UI.error80 }}>{state.error}</p>}
            {state.message && <p role="status" style={{ margin: 0 }}>{state.message}</p>}
            {state.error && <NdjcPillButton disabled={state.busy} onClick={actions.onRetry}>Retry</NdjcPillButton>}
            {state.availability === 'unavailable' && <p role="status">This cloud store can no longer be renewed.</p>}
            {state.availability === 'unknown' && !state.error && (state.refreshingPrices ? <p role="status">Checking cloud status…</p> : <><p role="status">Cloud status is unavailable.</p><NdjcPillButton disabled={state.busy} onClick={actions.onRetry}>Retry status</NdjcPillButton></>)}
            {state.hasPending ? <>
              <NdjcPillButton disabled={state.busy} onClick={actions.onCheck}>Check payment</NdjcPillButton>
              <NdjcPillButton disabled={state.busy} onClick={actions.onResume}>Resume PayPal</NdjcPillButton>
              <button type="button" disabled={state.busy} onClick={actions.onDiscard}
                style={{ border: 0, background: 'transparent', padding: 8, cursor: 'pointer' }}>
                <EditItemBodySmallText>Clear saved checkout</EditItemBodySmallText>
              </button>
            </> : (state.availability === 'scheduled' || state.availability === 'payment') && <>
              <NdjcPrimaryActionButton disabled={!state.canCheckout} isLoading={state.busy && !state.refreshingPrices} onClick={actions.onCheckout}>
                {'Continue with PayPal' + (state.selectedPriceLabel ? ' · ' + state.selectedPriceLabel : '')}
              </NdjcPrimaryActionButton>
              {state.policyUrls && <p style={{ margin: 0, textAlign: 'center',
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                color: colors.textMuted }}>
                Review the <a href={state.policyUrls.terms} target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
                <a href={state.policyUrls.refund} target="_blank" rel="noopener noreferrer">Refund Policy</a> before paying.
              </p>}
            </>}
          </div>

          <EditItemSectionCard>
            <EditItemSectionTitle title="What cloud service does" />
            <EditItemBodySmallText>Cloud service keeps online bookings, customer chats, updates and push notifications available for this hub. When service expires, cloud features may become limited.</EditItemBodySmallText>
          </EditItemSectionCard>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
