'use client'

export const NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR = '--ndjc-bottom-bar-height'
export const NDJC_BOTTOM_BAR_RESERVE_CSS_VAR = '--ndjc-bottom-bar-reserve'

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

// Change this value to update the shared brand color throughout the UI.
const NDJC_BRAND_COLOR = '#E96B72'
const brandChannels = [1, 3, 5].map(offset => parseInt(NDJC_BRAND_COLOR.slice(offset, offset + 2), 16))
const brandRgb = brandChannels.join(', ')
const brandPressed = '#' + brandChannels.map(channel =>
  Math.round(channel * 0.85).toString(16).padStart(2, '0')).join('')

export const APK_SHOWCASE_COLOR_TOKENS = {
  accent: NDJC_BRAND_COLOR,
  accentPressed: brandPressed,
  accentRgb: brandRgb,
  primary: NDJC_BRAND_COLOR,
  primaryPressed: brandPressed,
  primaryRgb: brandRgb
} as const

export const NDJC_GLOBAL_UI_TOKENS = {
  colors: {
    background: '#F3F7F5',
    surface: '#FFFFFF',
    surfaceSoft: '#F8FAF9',
    depositBadgeBackground: '#E3EDF6',
    depositBadgeText: '#355978',
    cardBackground: 'rgba(255, 255, 255, 0.9)',

    controlEmphasis: '#2b3033',
    controlWeakText: '#9aa3a0',
    controlDisabledSurface: '#dfe5e3',

    textPrimary: '#000000',
    textStrong: '#111111',
    textBody: '#202124',
    textSoft: '#344054',
    textSecondary: '#475467',
    textMuted: '#667085',
    textDisabled: 'rgba(32, 33, 36, 0.36)',
    textDisabledSoft: 'rgba(32, 33, 36, 0.26)',

    iconDisabled: 'rgba(32, 33, 36, 0.24)',

    brand: APK_SHOWCASE_COLOR_TOKENS.accent,
    brandPressed: APK_SHOWCASE_COLOR_TOKENS.accentPressed,
    brandRgb: APK_SHOWCASE_COLOR_TOKENS.accentRgb,
    brandStrong: APK_SHOWCASE_COLOR_TOKENS.primary,
    brandStrongPressed: APK_SHOWCASE_COLOR_TOKENS.primaryPressed,
    brandStrongRgb: APK_SHOWCASE_COLOR_TOKENS.primaryRgb,
    brandSoft: `rgba(${brandRgb}, 0.08)`,

    success: '#15803D',
    successSoft: 'rgba(21, 128, 61, 0.12)',
    warning: '#B45309',
    warningSoft: 'rgba(180, 83, 9, 0.12)',
    danger: '#B4232A',
    dangerSoft: 'rgba(180, 35, 42, 0.12)',

    border: 'rgba(15, 23, 42, 0.08)',
    divider: 'rgba(15, 23, 42, 0.06)',
    overlay: 'rgba(15, 23, 42, 0.42)'
  },

  typography: {
    adminPageTitle: {
      fontSize: 38,
      lineHeight: 1.02,
      fontWeight: 800,
      letterSpacing: '-0.045em'
    },
    adminCloudTitle: {
      fontSize: 14,
      lineHeight: 1.3,
      fontWeight: 600
    },
    adminSectionLabel: {
      fontSize: 12,
      lineHeight: 1.35,
      fontWeight: 500
    },
    entryTitle: {
      fontSize: 16,
      lineHeight: 1.18,
      fontWeight: 650,
      pressedFontWeight: 700
    },
    entryDescription: {
      fontSize: 12,
      lineHeight: 1.25,
      fontWeight: 400,
      pressedFontWeight: 500
    },
    titleMedium: {
      fontSize: 16,
      lineHeight: 1.35,
      fontWeight: 600
    },
    bodyMedium: {
      fontSize: 14,
      lineHeight: 1.45,
      fontWeight: 400
    },
    bodySmall: {
      fontSize: 12,
      lineHeight: 1.35,
      fontWeight: 400
    }
  },

  spacing: {
    xxs: 4,
    xs: 6,
    sm: 8,
    md: 10,
    lg: 12,
    xl: 14,
    xxl: 16,
    pageX: 24,
    pageTop: 56,
    pageBottom: 32
  },

  layout: {
    screenPaddingX: 16,
    contentPaddingX: 50,
    contentPaddingTop: 60,
    contentPaddingBottom: 32,
    topContentPadding: 60,
    bottomContentPadding: 32,
    contentMaxWidth: 420,
    titleInsetX: 0,
    keyboardFocusTopGap: 112
  },

  rhythm: {
    titleToFirstSection: 28,
    sectionToSection: 28,
    sectionTitleToContent: 16,
    fieldToField: 20,
    helperToNextField: 18,
    fieldToHelper: 10,
    mediaTop: 14,
    bottomActionTop: 28
  },

  radius: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    sheet: 28,
    full: 999
  },

  shadow: {
    card: '0 10px 28px rgba(0, 0, 0, 0.035)',
    floating: '0 16px 36px rgba(15, 23, 42, 0.14)',
    pressed: '0 8px 20px rgba(15, 23, 42, 0.08)'
  },

  motion: {
    pressScale: 0.985,
    iconPressScale: 1.08,
    fast: '120ms ease',
    normal: '180ms ease',
    slow: '240ms ease'
  },

  icon: {
    entrySize: 19,
    entryContainerSize: 22,
    cloudMarkSize: 74,
    strokeWidth: 2
  },

  components: {
    card: {
      radius: 20,
      paddingTop: 18,
      paddingX: 18,
      paddingBottom: 16
    },
    entryRow: {
      minHeight: 54,
      minHeightWithDescription: 64,
      radius: 16,
      gap: 13,
      paddingX: 12,
      paddingY: 8
    },
    badge: {
      height: 24,
      radius: 999,
      paddingX: 10,
      fontSize: 12,
      fontWeight: 650
    },
    button: {
      height: 48,
      radius: 16,
      fontSize: 15,
      fontWeight: 800
    },
    input: {
      height: 48,
      radius: 16,
      fontSize: 15
    }
  },

  admin: {
    cardGap: 10,
    cloudInnerGap: 10,
    cloudLineGap: 4,
    spacer8: 8,
    spacer6: 6,
    statusSpacer: 14
  }
} as const

export const APK_CORE_UI = {
  white: '#ffffff',
  black: '#000000',
  ink: '#111827',
  ink2: '#374151',
  muted: '#6b7280',
  brand: APK_SHOWCASE_COLOR_TOKENS.accent,
  green: APK_SHOWCASE_COLOR_TOKENS.primary,
  danger: '#e53935',
  border: 'rgba(0, 0, 0, 0.10)',
  borderStrong: 'rgba(0, 0, 0, 0.70)',
  borderDisabled: 'rgba(0, 0, 0, 0.30)',
  softSurface: '#f3f4f6',
  transparent: 'transparent',
  chipUnselectedBg: 'rgba(255, 255, 255, 0.72)',
  chipAccentBorder: 'rgba(142, 92, 255, 0.32)',
  chipSubtleText: 'rgba(0, 0, 0, 0.55)',
  chipSubtleBorder: 'rgba(0, 0, 0, 0.14)',

  fieldRadius: 16,
  fieldMinHeight: 56,
  fieldPaddingX: 14,
  fieldPaddingY: 10,
  fieldLabelSize: 12,
  fieldTextSize: 15,
  fieldIconSize: 20,
  fieldIndicatorWidth: 1.5,

  primaryButtonHeight: 56,
  primaryButtonRadius: 16,
  primaryButtonPaddingX: 18,
  primaryButtonPaddingY: 12,
  primaryButtonFontSize: 16,
  primaryButtonPressedScale: 0.965,
  primaryButtonElevation: '0 6px 14px rgba(0, 0, 0, 0.16)',
  primaryButtonPressedElevation: '0 2px 6px rgba(0, 0, 0, 0.10)',
  primaryButtonDisabledBg: 'rgba(0, 0, 0, 0.10)',
  primaryButtonDisabledText: 'rgba(0, 0, 0, 0.45)',

  pillHeight: 26,
  pillRadius: 999,
  pillPaddingX: 12,
  pillPaddingY: 4,
  pillFontSize: 12,
  pillBorderWidth: 0,
  pillPressedScale: 0.985,

  controlPillPaddingX: 12,
  controlPillPaddingY: 6,
  controlPillBorderWidth: 1,

  inlineTabHeight: 36,
  inlineTabRadius: 10,
  inlineTabPaddingX: 12,
  inlineTabPaddingY: 6,
  inlineTabSelectedColor: APK_SHOWCASE_COLOR_TOKENS.accent,
  inlineTabUnselectedColor: 'rgba(0, 0, 0, 0.55)',
  inlineTabSelectedWeight: 600,
  inlineTabUnselectedWeight: 500,

  checkboxSize: 24,
  checkboxRadius: 7,
  checkboxCheckedColor: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  checkboxUncheckedColor: '#b8c1be',
  checkboxCheckmarkColor: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  checkboxPressedScale: 0.965,

  toggleWidth: 48,
  toggleHeight: 28,
  toggleThumbSize: 22,
  toggleThumbInset: 3,
  toggleCheckedTrackColor: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  toggleCheckedThumbColor: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  toggleUncheckedTrackColor: NDJC_GLOBAL_UI_TOKENS.colors.controlDisabledSurface,
  toggleUncheckedThumbColor: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  toggleLabelColor: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
  toggleDisabledOpacity: 0.55,

  dialogRadius: 24,
  dialogPadding: 24,
  dialogWidth: 340,
  dialogBackdropColor: 'rgba(0, 0, 0, 0.42)',
  dialogContainerColor: '#ffffff',
  dialogContentColor: 'rgba(0, 0, 0, 0.80)',
  dialogTitleColor: '#000000',
  dialogMessageColor: 'rgba(0, 0, 0, 0.70)',
  dialogSecondaryActionColor: 'rgba(0, 0, 0, 0.60)',
  dialogPrimaryActionColor: APK_SHOWCASE_COLOR_TOKENS.primary,
  dialogDisabledActionColor: 'rgba(0, 0, 0, 0.30)',
  dialogDestructiveActionColor: '#e53935',
  dialogElevation: '0 10px 28px rgba(0, 0, 0, 0.22)',
  dialogTitleSize: 22,
  dialogTitleLineHeight: 1.2,
  dialogMessageSize: 14,
  dialogMessageLineHeight: 1.45,
  dialogButtonHeight: 40,
  dialogButtonPaddingX: 12,
  dialogButtonRadius: 999,

  emptyVerticalPadding: 32,
  emptyGap: 4,
  emptyTitleSize: 14,
  emptyTitleLineHeight: 1.35,
  emptyTitleWeight: 400,
  emptyMessageSize: 12,
  emptyMessageLineHeight: 1.35,
  emptyMessageWeight: 400,
  emptyTextColor: 'rgba(0, 0, 0, 0.70)',

  noMoreBalancedEdgeGap: 18,
  noMorePaddingTop: 16,
  noMorePaddingBottom: 24,
  noMoreTextSize: 12,
  noMoreLineHeight: 1.35,
  noMoreTextColor: 'rgba(0, 0, 0, 0.45)',

  snackbarRadius: 16,
  snackbarPaddingX: 16,
  snackbarPaddingY: 14,
  snackbarBottomOffset: 64,
  snackbarShadow: '0 1px 3px rgba(0, 0, 0, 0.18)',
  snackbarBg: '#ffffff',
  snackbarTextColor: '#111827',
  snackbarTextSize: 14,
  snackbarTextLineHeight: 1.35,

  syncBannerRadius: 16,
  syncBannerOuterPaddingX: 12,
  syncBannerOuterPaddingY: 10,
  syncBannerInnerPaddingX: 12,
  syncBannerInnerPaddingY: 10,
  syncBannerElevation: '0 6px 14px rgba(0, 0, 0, 0.12)',
  syncBannerBg: '#ffffff',
  syncBannerTextColor: '#111827',
  syncBannerActionColor: APK_SHOWCASE_COLOR_TOKENS.primary,
  syncBannerTextSize: 14,
  syncBannerTextLineHeight: 1.35
} as const

export const APK_EDIT_ITEM_UI = {
  topContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop,
  screenPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  bottomContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,
  sectionTop: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionToSection,
  titleToHint: NDJC_GLOBAL_UI_TOKENS.spacing.xs,
  hintToContent: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent,
  fieldGap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField,
  sectionBottom: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection,
  spacer8: NDJC_GLOBAL_UI_TOKENS.spacing.sm,
  chipGap: NDJC_GLOBAL_UI_TOKENS.spacing.sm,
  mediaGridTop: NDJC_GLOBAL_UI_TOKENS.rhythm.mediaTop,
  labelGap: NDJC_GLOBAL_UI_TOKENS.spacing.xs,
  smallGap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs,
  midGap: NDJC_GLOBAL_UI_TOKENS.rhythm.helperToNextField,
  saveHintTop: NDJC_GLOBAL_UI_TOKENS.rhythm.bottomActionTop,
  saveButtonTop: NDJC_GLOBAL_UI_TOKENS.spacing.md,

  titleFontSize: 30,
  titleLineHeight: 1.08,
  titleFontWeight: 800,
  titleLetterSpacing: '-0.045em',

  sectionTitleFontSize: 16,
  sectionTitleLineHeight: 1.3,
  sectionTitleFontWeight: 700,

  labelFontSize: 12,
  labelLineHeight: 1.25,
  labelFontWeight: 650,

  bodySmallFontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontSize,
  bodySmallLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.lineHeight,
  bodySmallFontWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontWeight,

  bodyMediumFontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.fontSize,
  bodyMediumLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.lineHeight,
  bodyMediumFontWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.fontWeight,

  sectionCardRadius: NDJC_GLOBAL_UI_TOKENS.components.card.radius,
  sectionCardPaddingTop: 18,
  sectionCardPaddingX: 18,
  sectionCardPaddingBottom: 18,
  sectionCardGap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent,

  fieldMinHeight: 48,
  fieldRadius: NDJC_GLOBAL_UI_TOKENS.components.input.radius,
  fieldPaddingX: 14,
  fieldPaddingY: 11,
  fieldBorderWidth: 1,
  fieldBorderColor: 'rgba(15, 23, 42, 0.06)',
  fieldFocusBorderColor: 'rgba(15, 23, 42, 0.22)',
  fieldErrorBorderColor: `rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.72)`,
  fieldFocusShadow: '0 0 0 3px rgba(15, 23, 42, 0.045)',
  fieldErrorShadow: `0 0 0 3px rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.08)`,
  fieldBackground: 'rgba(255, 255, 255, 0.72)',
  fieldFocusedBackground: 'rgba(255, 255, 255, 0.88)',
  fieldPlaceholderColor: 'rgba(71, 84, 103, 0.68)',
  fieldPlaceholderOpacity: 1,
  fieldPlaceholderFontWeight: 500,

  submitButtonHeight: 52,
  submitButtonTopGap: 22,
  submitButtonBottomGap: 18,
  submitButtonRadius: 18,
  submitButtonFontSize: 15,
  submitButtonFontWeight: 800,
  submitButtonLineHeight: 20,
  submitButtonShadow: `0 12px 24px rgba(${brandRgb}, 0.18)`,
  submitButtonPressedShadow: `0 8px 18px rgba(${brandRgb}, 0.14)`,
  submitButtonDisabledBg: 'rgba(15, 23, 42, 0.08)',
  submitButtonDisabledText: 'rgba(15, 23, 42, 0.32)',

  black: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
  sectionLabelColor: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
  body70: NDJC_GLOBAL_UI_TOKENS.colors.textSecondary,
  body55: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
  error80: NDJC_GLOBAL_UI_TOKENS.colors.danger
} as const
