'use client'

import { NDJC_TEXT_STYLES } from '../common/showcaseTextConfig'
import { NDJC_UI_COLORS } from '../common/showcaseColorConfig'
import React from 'react'
import { CloudServiceStatusCard, CloudStatusRefreshNotice } from './cloudServiceStatusCard'
import type { CloudRenewalActions, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcLoadingStatus,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText
} from '../showcaseCommonComponents'
import { NdjcInfoValueRow } from '../common/showcaseEditItem'
import { NdjcStatusBadge } from '../common/showcaseFeedback'
import { NdjcControlPillButton } from '../common/showcaseControls'

const { colors, components, rhythm, spacing, shadow } = NDJC_GLOBAL_UI_TOKENS

const surfaceStyle: React.CSSProperties = {
  width: '100%', minWidth: 0, boxSizing: 'border-box', display: 'grid',
  gap: rhythm.sectionTitleToContent,
  padding: `${components.card.paddingTop}px ${components.card.paddingX}px ${components.card.paddingBottom}px`,
  borderRadius: components.card.radius, background: colors.cardBackground, boxShadow: shadow.card
}

export function ShowcaseCloudRenewal({ state, actions }: { state: CloudRenewalUiState; actions: CloudRenewalActions }) {
  return (
    <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
      <section style={{
        width: '100%', height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`
      }}>
        <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: NDJC_GLOBAL_UI_TOKENS.pageTitle.contentGap }}>
          <EditItemHeaderText title="Cloud renewal" subtitle="Extend cloud service for this customer hub." />

          <section style={{ display: 'grid', gap: rhythm.sectionToSection }}>
            {state.cloudStatusCard && <CloudServiceStatusCard state={state.cloudStatusCard} />}
            {state.cloudStatusRefreshFailed && actions.onRetryCloudStatus && <CloudStatusRefreshNotice onRetry={actions.onRetryCloudStatus} />}

            {(state.availability === 'scheduled' || state.availability === 'payment') && <EditItemSectionCard>
              <EditItemSectionTitle title="Choose renewal period" subtitle="Choose how long to extend this hub’s cloud service." />
              {state.refreshingPrices && !state.hasPrices && <NdjcLoadingStatus text="Loading renewal prices…" />}
              {state.options.length > 0 && <div role="radiogroup" aria-label="Renewal period" style={{ display: 'grid', gap: spacing.md }}>
                <style>{`
                  .ndjc-renewal-option:not([data-disabled="true"]):active {
                    transform: scale(${NDJC_GLOBAL_UI_TOKENS.motion.pressScale});
                    box-shadow: none;
                  }
                  @media (prefers-reduced-motion: reduce) {
                    .ndjc-renewal-option { transition: none !important; }
                  }
                `}</style>
                {state.options.map(option => {
                  const selected = state.selected === option.id
                  const disabled = state.busy || state.hasPending
                  return <label key={option.id} className="ndjc-renewal-option" data-disabled={disabled} style={{
                    display: 'flex', alignItems: 'center', gap: spacing.lg, padding: `${spacing.lg}px ${spacing.xl}px`,
                    border: `1.5px solid ${selected ? NDJC_UI_COLORS.accent : colors.border}`,
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    background: selected ? `${NDJC_UI_COLORS.accent}14` : colors.cardBackground,
                    color: colors.textStrong, cursor: disabled ? 'default' : 'pointer',
                    transition: `transform ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, border-color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`,
                    ...NDJC_TEXT_STYLES.fieldLabel
                  }}>
                    <input type="radio" name="renewal-period" checked={selected}
                      disabled={disabled} onChange={() => actions.onSelect(option.id)}
                      style={{
                        appearance: 'none', WebkitAppearance: 'none', width: 18, height: 18, borderRadius: '50%',
                        margin: 0, flexShrink: 0, cursor: disabled ? 'default' : 'pointer',
                        border: `1.5px solid ${selected ? NDJC_UI_COLORS.accent : colors.border}`,
                        background: selected
                          ? `radial-gradient(circle, #FFFFFF 0 3px, ${NDJC_UI_COLORS.accent} 3.5px)`
                          : colors.cardBackground
                      }} />
                    <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: spacing.xxs }}>
                      <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.xs }}>
                        <strong style={{ fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize }}>{option.label} renewal</strong>
                        <strong style={{ fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize }}>{option.priceLabel}</strong>
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm,
                        color: colors.textMuted, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize }}>
                        {option.dailyPriceLabel}
                        {option.isBestValue && <NdjcStatusBadge tone="accent">Best value</NdjcStatusBadge>}
                      </span>
                    </span>
                  </label>
                })}
              </div>}
              {state.hasPending && (state.paymentAction === 'resume' || state.canCancel) &&
                <EditItemBodySmallText>To change your plan, cancel this order first.</EditItemBodySmallText>}
            </EditItemSectionCard>}

            {(state.availability === 'scheduled' || state.availability === 'payment') && state.options.length > 0 && <section style={surfaceStyle} aria-label="After this renewal">
              <EditItemSectionTitle title="After this renewal" />
              <NdjcInfoValueRow label="Renewal start" value={state.renewalStartLabel} />
              <NdjcInfoValueRow label="Estimated new expiry" value={state.estimatedEndLabel} />
              {state.renewalBasisText && <EditItemBodySmallText>{state.renewalBasisText}</EditItemBodySmallText>}
            </section>}

            <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
              {state.error && <p role="alert" style={{ margin: 0, color: APK_EDIT_ITEM_UI.error80 }}>{state.error}</p>}
              {state.message && <p role="status" style={{ margin: 0 }}>{state.message}</p>}
              {state.availability === 'unavailable' && <p role="status">This cloud store can no longer be renewed.</p>}
              {state.availability === 'unknown' && !state.error && <p role="status">Cloud status is unavailable.</p>}
              {(state.hasPending || state.availability !== 'unavailable' && (
                state.availability === 'scheduled' || state.availability === 'payment' || state.availability === 'unknown'
              )) && <>
                <div style={{ display: 'grid', gap: spacing.xxl }}>
                  <NdjcControlPillButton tone="adminAction" active fullWidth
                    disabled={state.busy || state.availability === 'unavailable' || state.paymentAction === 'processing' || state.paymentAction === 'failed' ||
                      (state.paymentAction === 'checkout' && !state.canCheckout)}
                    onClick={state.paymentAction === 'resume' ? actions.onResume :
                      state.paymentAction === 'retry' || state.availability === 'unknown' ? actions.onRetry : actions.onCheckout}>
                    {state.paymentAction === 'resume' ? 'Resume PayPal' :
                      state.paymentAction === 'processing' ? 'Processing payment…' :
                      state.paymentAction === 'failed' ? 'Renewal failed' :
                      state.paymentAction === 'retry' || state.availability === 'unknown' ? 'Retry status' :
                      'Continue with PayPal' + (state.selectedPriceLabel ? ' · ' + state.selectedPriceLabel : '')}
                  </NdjcControlPillButton>
                  <NdjcControlPillButton tone="normal" shape="adminAction" fullWidth disabled={!state.canCancel || state.busy} onClick={actions.onCancel}>
                    Cancel order
                  </NdjcControlPillButton>
                </div>
                {state.policyUrls && !state.hasPending && state.paymentAction === 'checkout' &&
                <p style={{ margin: 0, textAlign: 'center',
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
      </section>
    </NdjcUnifiedBackground>
  )
}
