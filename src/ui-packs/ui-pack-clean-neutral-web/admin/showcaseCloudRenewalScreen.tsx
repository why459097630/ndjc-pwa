'use client'

import React from 'react'
import type { CloudRenewalActions, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton, NdjcPrimaryActionButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText
} from '../showcaseCommonComponents'

function StatusValue({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
      <EditItemBodySmallText>{label}</EditItemBodySmallText>
      <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
        fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
        fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight, overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  )
}

export function ShowcaseCloudRenewal({ state, actions }: { state: CloudRenewalUiState; actions: CloudRenewalActions }) {
  const rhythm = NDJC_GLOBAL_UI_TOKENS.rhythm
  return (
    <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
      <section style={{
        width: '100%', height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`
      }}>
        <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: rhythm.titleToFirstSection }}>
          <EditItemHeaderText title="Cloud renewal" subtitle="Extend cloud service for this customer hub." />
          <div style={{ display: 'grid', gap: rhythm.sectionToSection }}>
            <EditItemSectionCard>
              <EditItemSectionTitle title="What cloud service does" />
              <EditItemBodySmallText>Cloud service keeps online bookings, customer chats, updates and push notifications available for this hub. When service expires, cloud features may become limited.</EditItemBodySmallText>
            </EditItemSectionCard>
            <EditItemSectionCard>
              <EditItemSectionTitle title="Customer hub" />
              <StatusValue label="Store ID" value={state.storeId} />
              <EditItemBodySmallText>This renewal applies only to this customer hub. No new hub will be generated.</EditItemBodySmallText>
            </EditItemSectionCard>
            <EditItemSectionCard>
              <EditItemSectionTitle title="Current cloud service" />
              {state.remainingLabel && <strong style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
                fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight }}>{state.remainingLabel}</strong>}
              <div style={{ display: 'grid', gap: rhythm.fieldToField }}>
                <StatusValue label="Status" value={state.statusLabel} />
                <StatusValue label="Current expiry" value={state.currentEndLabel} />
                {state.deleteAtLabel !== '—' && <StatusValue label="Scheduled deletion" value={state.deleteAtLabel} />}
              </div>
            </EditItemSectionCard>
            {state.refreshingPrices && <EditItemBodySmallText>
              {state.hasPrices ? 'Updating prices…' : 'Loading renewal prices…'}
            </EditItemBodySmallText>}
            {state.options.length > 0 && <EditItemSectionCard>
              <EditItemSectionTitle title="Choose renewal period" subtitle="Choose how long to extend this hub’s cloud service." />
              <div role="radiogroup" aria-label="Renewal period" style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
                {state.options.map(option => {
                  const selected = state.selected === option.id
                  return <label key={option.id} style={{
                    display: 'flex', alignItems: 'center', gap: rhythm.fieldToHelper, padding: '12px 16px',
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    background: selected ? 'rgba(45, 50, 52, 0.08)' : 'rgba(255, 255, 255, 0.5)',
                    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, cursor: state.busy || state.hasPending ? 'default' : 'pointer'
                  }}>
                    <input type="radio" name="renewal-period" checked={selected}
                      disabled={state.busy || state.hasPending} onChange={() => actions.onSelect(option.id)}
                      style={{ margin: 0, accentColor: NDJC_GLOBAL_UI_TOKENS.colors.brandStrong }} />
                    <span style={{ flex: 1, display: 'grid', gap: 2 }}>
                      <strong>{option.priceLabel}</strong>
                      <span>{option.label} renewal{option.isBestValue ? ' · Best value' : ''}</span>
                      <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize }}>
                        {option.description} · {option.dailyPriceLabel}
                      </span>
                    </span>
                  </label>
                })}
              </div>
            </EditItemSectionCard>}
            {state.options.length > 0 && <EditItemSectionCard>
              <EditItemSectionTitle title="After this renewal" />
              <StatusValue label="Current expiry" value={state.currentEndLabel} />
              <StatusValue label="Estimated new expiry" value={state.estimatedEndLabel} />
              <EditItemBodySmallText>{state.renewalBasisText}</EditItemBodySmallText>
            </EditItemSectionCard>}
          </div>
          <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
            {state.error && <p role="alert" style={{ margin: 0, color: APK_EDIT_ITEM_UI.error80 }}>{state.error}</p>}
            {state.message && <p role="status" style={{ margin: 0 }}>{state.message}</p>}
            {state.error && <NdjcPillButton disabled={state.busy} onClick={actions.onRetry}>Retry</NdjcPillButton>}
            {state.hasPending ? <>
              <NdjcPillButton disabled={state.busy} onClick={actions.onCheck}>Check payment</NdjcPillButton>
              <NdjcPillButton disabled={state.busy} onClick={actions.onResume}>Resume PayPal</NdjcPillButton>
              <button type="button" disabled={state.busy} onClick={actions.onDiscard}
                style={{ border: 0, background: 'transparent', padding: 8, cursor: 'pointer' }}>
                <EditItemBodySmallText>Clear saved checkout</EditItemBodySmallText>
              </button>
            </> : <>
              <NdjcPrimaryActionButton disabled={!state.canCheckout} isLoading={state.busy && !state.refreshingPrices} onClick={actions.onCheckout}>
                {'Continue with PayPal' + (state.selectedPriceLabel ? ' · ' + state.selectedPriceLabel : '')}
              </NdjcPrimaryActionButton>
              {state.policyUrls && <p style={{ margin: 0, textAlign: 'center',
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}>
                Review the <a href={state.policyUrls.terms} target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
                <a href={state.policyUrls.refund} target="_blank" rel="noopener noreferrer">Refund Policy</a> before paying.
              </p>}
            </>}
          </div>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
