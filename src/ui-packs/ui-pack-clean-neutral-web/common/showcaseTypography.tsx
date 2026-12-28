'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT_STYLES } from './showcaseTextConfig'
import React from 'react'

export function NdjcPageTitle({ style, ...props }: React.ComponentPropsWithoutRef<'h1'>) {
  return <h1 {...props} style={{
    textRendering: 'geometricPrecision',
    ...style,
    ...NDJC_TEXT_STYLES.pageTitle,
    color: NDJC_UI_COLORS.titleText
  }} />
}
