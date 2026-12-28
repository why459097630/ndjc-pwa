'use client'

import React from 'react'
import { APK_EDIT_ITEM_UI } from './showcaseTokens'

export function NdjcPageTitle({ style, ...props }: React.ComponentPropsWithoutRef<'h1'>) {
  return <h1 {...props} style={{
    fontSize: APK_EDIT_ITEM_UI.titleFontSize,
    lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
    fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
    letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
    textRendering: 'geometricPrecision',
    ...style
  }} />
}
