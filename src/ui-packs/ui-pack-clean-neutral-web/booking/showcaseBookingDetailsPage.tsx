'use client'

import React from 'react'
import {
  APK_EDIT_ITEM_UI,
  NDJC_GLOBAL_UI_TOKENS,
  EditItemHeaderText,
  EditItemSpacer
} from '../showcaseCommonComponents'

export function BookingDetailsPage({ title, subtitle, children }: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <main className="ndjc-booking-details-page" style={{
      width: '100%', height: '100%', minHeight: 0, boxSizing: 'border-box',
      padding: `${APK_EDIT_ITEM_UI.topContentPadding}px ${APK_EDIT_ITEM_UI.screenPadding}px calc(${APK_EDIT_ITEM_UI.bottomContentPadding}px + env(safe-area-inset-bottom))`,
      overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain'
    }}>
      <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto' }}>
        <EditItemHeaderText title={title} subtitle={subtitle} />
        <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionBottom} />
        {children}
      </section>
    </main>
  )
}
