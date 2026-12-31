'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'

import { NDJC_PAGE_HORIZONTAL_PADDING } from './showcaseLayoutConfig'

export const NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR = '--ndjc-bottom-bar-height'
export const NDJC_BOTTOM_BAR_RESERVE_CSS_VAR = '--ndjc-bottom-bar-reserve'

const NDJC_PAGE_TITLE_SPACING = {
  top: 60,
  subtitleGap: 6,
  contentGap: 24
} as const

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
  pageTitle: NDJC_PAGE_TITLE_SPACING,
  optionChip: {
    height: 26,
    radius: 999,
    paddingX: 12,
    pressedScale: 0.985,
    selectedBackground: NDJC_UI_COLORS.sectionTitleText,
    selectedText: '#FFFFFF',
    unselectedBackground: 'transparent',
    unselectedText: '#64748B',
    pressedBackground: '#4758C4',
    tagBackground: '#E4E8FF',
    tagText: '#4355C5'
  },
  colors: {
    ...NDJC_UI_COLORS,
    background: NDJC_UI_COLORS.pageBackground,
    surface: NDJC_UI_COLORS.cardBackground,
    surfaceSoft: NDJC_UI_COLORS.navigationBackground,
    depositBadgeBackground: '#E3EDF6',
    depositBadgeText: '#355978',
    cardBackground: NDJC_UI_COLORS.cardBackground,

    controlEmphasis: '#2b3033',
    controlWeakText: '#9aa3a0',
    controlDisabledSurface: '#dfe5e3',

    textPrimary: NDJC_UI_COLORS.titleText,
    textStrong: NDJC_UI_COLORS.titleText,
    textBody: NDJC_UI_COLORS.bodyText,
    textSoft: NDJC_UI_COLORS.bodyText,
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

    border: NDJC_UI_COLORS.border,
    divider: 'rgba(15, 23, 42, 0.06)',
    overlay: 'rgba(15, 23, 42, 0.42)'
  },

  typography: {
    adminPageTitle: NDJC_TEXT_STYLES.pageTitle,
    adminCloudTitle: NDJC_TEXT_STYLES.fieldLabel,
    adminSectionLabel: NDJC_TEXT_STYLES.fieldLabel,
    entryTitle: { ...NDJC_TEXT_STYLES.body, fontWeight: NDJC_TEXT.weights.medium, pressedFontWeight: NDJC_TEXT.weights.bold },
    entryDescription: { ...NDJC_TEXT_STYLES.helper, pressedFontWeight: NDJC_TEXT.weights.medium },
    titleMedium: NDJC_TEXT_STYLES.sectionTitle,
    bodyMedium: NDJC_TEXT_STYLES.body,
    bodySmall: NDJC_TEXT_STYLES.helper
  },

  workspaceSpacing: {
    titleToControls: 16,
    controlRowGap: 8,
    controlsToList: 8,
    expandedListGap: 8,
    collapsedControlGap: 4,
    collapsedToList: 8,
    filterRowGap: 4
  },

  spacing: {
    xxs: 4,
    xs: 6,
    sm: 8,
    md: 10,
    lg: 12,
    xl: 14,
    xxl: 16,
    pageX: NDJC_PAGE_HORIZONTAL_PADDING,
    pageTop: 56,
    pageBottom: 32
  },

  layout: {
    screenPaddingX: NDJC_PAGE_HORIZONTAL_PADDING,
    contentPaddingX: NDJC_PAGE_HORIZONTAL_PADDING,
    contentPaddingTop: NDJC_PAGE_TITLE_SPACING.top,
    contentPaddingBottom: 32,
    topContentPadding: NDJC_PAGE_TITLE_SPACING.top,
    bottomContentPadding: 32,
    contentMaxWidth: 420,
    titleInsetX: 0,
    keyboardFocusTopGap: 112
  },

  rhythm: {
    titleToFirstSection: NDJC_PAGE_TITLE_SPACING.contentGap,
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
      fontSize: NDJC_TEXT.sizes.small,
      fontWeight: NDJC_TEXT.weights.medium
    },
    button: {
      height: 48,
      radius: 16,
      ...NDJC_TEXT_STYLES.button
    },
    input: {
      height: 36,
      radius: 18,
      fontSize: NDJC_TEXT.sizes.body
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
  ink: NDJC_UI_COLORS.titleText,
  ink2: NDJC_UI_COLORS.bodyText,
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
  fieldLabelSize: NDJC_TEXT.sizes.label,
  fieldTextSize: NDJC_TEXT.sizes.body,
  fieldIconSize: 20,
  fieldIndicatorWidth: 1.5,

  primaryButtonHeight: 56,
  primaryButtonRadius: 16,
  primaryButtonPaddingX: 18,
  primaryButtonPaddingY: 12,
  primaryButtonFontSize: NDJC_TEXT.sizes.label,
  primaryButtonPressedScale: 0.965,
  primaryButtonElevation: '0 6px 14px rgba(0, 0, 0, 0.16)',
  primaryButtonPressedElevation: '0 2px 6px rgba(0, 0, 0, 0.10)',
  primaryButtonDisabledBg: 'rgba(0, 0, 0, 0.10)',
  primaryButtonDisabledText: 'rgba(0, 0, 0, 0.45)',

  pillHeight: 26,
  pillRadius: 999,
  pillPaddingX: 12,
  pillPaddingY: 4,
  pillFontSize: NDJC_TEXT.sizes.small,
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
  inlineTabSelectedWeight: NDJC_TEXT.weights.medium,
  inlineTabUnselectedWeight: NDJC_TEXT.weights.medium,

  checkboxSize: 24,
  checkboxRadius: 6,
  checkboxCheckedColor: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  checkboxUncheckedColor: '#b8c1be',
  checkboxBrandCheckedColor: NDJC_UI_COLORS.accent,
  checkboxBrandUncheckedColor: NDJC_UI_COLORS.sheetHandle,
  checkboxCheckmarkColor: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  checkboxPressedScale: 0.965,

  toggleWidth: 48,
  toggleHeight: 28,
  toggleThumbSize: 22,
  toggleThumbInset: 3,
  toggleCheckedTrackColor: NDJC_UI_COLORS.sectionTitleText,
  toggleCheckedThumbColor: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  toggleUncheckedTrackColor: '#CBD5E1',
  toggleUncheckedBorderColor: '#94A3B8',
  toggleDisabledTrackColor: '#E2E8F0',
  toggleUncheckedThumbColor: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  toggleLabelColor: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
  toggleDisabledOpacity: 0.55,

  dialogRadius: 24,
  dialogPadding: 24,
  dialogWidth: 340,
  dialogBackdropColor: NDJC_UI_COLORS.overlay,
  dialogContainerColor: NDJC_UI_COLORS.modalBackground,
  dialogBorderColor: NDJC_UI_COLORS.border,
  dialogContentColor: NDJC_UI_COLORS.bodyText,
  dialogTitleColor: NDJC_UI_COLORS.titleText,
  dialogMessageColor: NDJC_UI_COLORS.bodyText,
  dialogSecondaryActionColor: NDJC_UI_COLORS.mutedControlText,
  dialogPrimaryActionColor: NDJC_UI_COLORS.mutedControlText,
  dialogDisabledActionColor: NDJC_UI_COLORS.disabledText,
  dialogDestructiveActionColor: NDJC_GLOBAL_UI_TOKENS.colors.danger,
  dialogElevation: '0 10px 28px rgba(0, 0, 0, 0.22)',
  dialogTitleSize: NDJC_TEXT.sizes.section,
  dialogTitleLineHeight: NDJC_TEXT.lineHeights.body,
  dialogMessageSize: NDJC_TEXT.sizes.label,
  dialogMessageLineHeight: NDJC_TEXT.lineHeights.label,
  dialogButtonHeight: 40,
  dialogButtonPaddingX: 12,
  dialogButtonRadius: 999,

  emptyVerticalPadding: 32,
  emptyGap: 4,
  emptyTitleSize: NDJC_TEXT.sizes.body,
  emptyTitleLineHeight: NDJC_TEXT.lineHeights.body,
  emptyTitleWeight: NDJC_TEXT.weights.regular,
  emptyMessageSize: NDJC_TEXT.sizes.small,
  emptyMessageLineHeight: NDJC_TEXT.lineHeights.small,
  emptyMessageWeight: NDJC_TEXT.weights.regular,
  emptyTextColor: 'rgba(0, 0, 0, 0.70)',

  noMoreBalancedEdgeGap: 18,
  noMorePaddingTop: 16,
  noMorePaddingBottom: 24,
  noMoreTextSize: NDJC_TEXT.sizes.small,
  noMoreLineHeight: NDJC_TEXT.lineHeights.label,
  noMoreTextColor: 'rgba(0, 0, 0, 0.45)',

  snackbarRadius: 16,
  snackbarPaddingX: 16,
  snackbarPaddingY: 14,
  snackbarBottomOffset: 64,
  snackbarShadow: '0 1px 3px rgba(0, 0, 0, 0.18)',
  snackbarBg: NDJC_UI_COLORS.cardBackground,
  snackbarTextColor: NDJC_UI_COLORS.bodyText,
  snackbarTextSize: NDJC_TEXT.sizes.label,
  snackbarTextLineHeight: NDJC_TEXT.lineHeights.label,

  syncBannerRadius: 16,
  syncBannerOuterPaddingX: 12,
  syncBannerOuterPaddingY: 10,
  syncBannerInnerPaddingX: 12,
  syncBannerInnerPaddingY: 10,
  syncBannerElevation: '0 6px 14px rgba(0, 0, 0, 0.12)',
  syncBannerBg: NDJC_UI_COLORS.cardBackground,
  syncBannerTextColor: NDJC_UI_COLORS.bodyText,
  syncBannerActionColor: APK_SHOWCASE_COLOR_TOKENS.primary,
  syncBannerTextSize: NDJC_TEXT.sizes.label,
  syncBannerTextLineHeight: NDJC_TEXT.lineHeights.label
} as const

export const APK_EDIT_ITEM_UI = {
  topContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop,
  screenPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  bottomContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,
  sectionTop: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionToSection,
  titleToHint: NDJC_GLOBAL_UI_TOKENS.pageTitle.subtitleGap,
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

  titleFontSize: NDJC_TEXT.sizes.page,
  titleLineHeight: NDJC_TEXT.lineHeights.page,
  titleFontWeight: NDJC_TEXT.weights.heavy,
  titleLetterSpacing: NDJC_TEXT.letterSpacing,

  sectionTitleFontSize: NDJC_TEXT.sizes.section,
  sectionTitleLineHeight: NDJC_TEXT.lineHeights.body,
  sectionTitleFontWeight: NDJC_TEXT.weights.bold,

  labelFontSize: NDJC_TEXT.sizes.label,
  labelLineHeight: NDJC_TEXT.lineHeights.label,
  labelFontWeight: NDJC_TEXT.weights.medium,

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
  fieldSingleLineHeight: NDJC_GLOBAL_UI_TOKENS.components.input.height,
  fieldCompactMultilinePaddingY: 5,
  fieldRadius: NDJC_GLOBAL_UI_TOKENS.components.input.radius,
  fieldPaddingX: 14,
  fieldPaddingY: 11,
  fieldBorderWidth: 1,
  fieldBorderColor: NDJC_UI_COLORS.border,
  fieldFocusBorderColor: 'rgba(15, 23, 42, 0.22)',
  fieldErrorBorderColor: `rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.72)`,
  fieldFocusShadow: '0 0 0 3px rgba(15, 23, 42, 0.045)',
  fieldErrorShadow: `0 0 0 3px rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.08)`,
  fieldBackground: NDJC_UI_COLORS.inputBackground,
  fieldFocusedBackground: NDJC_UI_COLORS.inputBackground,
  fieldPlaceholderColor: 'rgba(71, 84, 103, 0.68)',
  fieldPlaceholderOpacity: 1,
  fieldPlaceholderFontWeight: NDJC_TEXT.weights.medium,

  submitButtonHeight: 52,
  submitButtonTopGap: 22,
  submitButtonBottomGap: 18,
  submitButtonRadius: 18,
  submitButtonFontSize: NDJC_TEXT.sizes.label,
  submitButtonFontWeight: NDJC_TEXT.weights.medium,
  submitButtonLineHeight: NDJC_TEXT.lineHeights.label,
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
