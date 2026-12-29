'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import { NDJC_WORKSPACE_MOTION } from './showcaseCollapsibleWorkspace'
import React from 'react'
import { createPortal } from 'react-dom'
import {
  APK_EDIT_ITEM_UI,
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'

export type BackHomeActions = import('@/contracts/showcase-ui/common').BackHomeActions

export type BottomActions = {
  onOpenStoreProfileView: () => void
  onOpenChat: () => void
  onOpenCustomerBookings: () => void
  onOpenAnnouncements: () => void
  onOpenFavorites: () => void
}
export type ShowcaseBottomBarTab =
  | 'Store'
  | 'Chat'
  | 'Appointments'
  | 'Favorites'
  | 'Announcements'

export const NdjcBottomBarHostContext = React.createContext<React.ReactNode>(null)

export function NdjcCenteredListState({ style, ...props }: React.ComponentPropsWithoutRef<'section'>) {
  return <section {...props} style={{
    width: '100%', height: '100%', minHeight: 0,
    maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
    display: 'grid', placeItems: 'center', boxSizing: 'border-box', ...style
  }} />
}

export function NdjcListContent({ style, ...props }: React.ComponentPropsWithoutRef<'section'>) {
  return <section {...props} style={{
    width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth, margin: '0 auto',
    display: 'flex', flexDirection: 'column', gap: NDJC_GLOBAL_UI_TOKENS.spacing.xs, ...style
  }} />
}

export const APK_SHELL_UI = {
  black: '#000000',
  white: '#ffffff',
  transparent: 'transparent',
  pageBg: NDJC_UI_COLORS.pageBackground,
  brand: APK_SHOWCASE_COLOR_TOKENS.accent,
  green: APK_SHOWCASE_COLOR_TOKENS.primary,
  ink: NDJC_UI_COLORS.titleText,
  muted: '#4b5563',
  mutedText: 'rgba(0, 0, 0, 0.82)',
  outerBg: NDJC_UI_COLORS.outerBackground,

  phoneViewportWidth: '100%',
  phoneViewportHeight: '100dvh',
  phoneMaxWidth: '480px',
  screenMinHeight: '100dvh',

  whiteCardScreenPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  whiteCardTopOffset: 60,
  whiteCardPaddingX: 16,
  whiteCardPaddingY: 16,
  whiteCardRadius: 24,
  whiteCardShadow: '0 3px 8px rgba(0, 0, 0, 0.08)',

  backButtonSize: 48,
  backButtonRadius: 20,
  backButtonShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
  backButtonPressedShadow: '0 4px 12px rgba(0, 0, 0, 0.06)',
  backButtonIconSize: 22,
  backButtonPressedScale: 0.97,
  backButtonPressedDurationMs: 120,

  topNavHorizontalPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  topNavTopPadding: 2,
  topNavToCardSpacing: 30,
  topNavZ: 1000,
  topNavButtonSlotSize: 50,

  homeEntryHorizontalPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  homeEntryVerticalPadding: 8,

  titleBlockPaddingX: 16,
  titleBlockGap: 6,
  titleSize: NDJC_TEXT.sizes.page,
  titleLineHeight: NDJC_TEXT.lineHeights.page,
  titleWeight: NDJC_TEXT.weights.heavy,
  subtitleSize: NDJC_TEXT.sizes.label,
  subtitleLineHeight: NDJC_TEXT.lineHeights.label,
  subtitleWeight: NDJC_TEXT.weights.regular,

  contentPaddingX: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  contentPaddingTop: 12,
  contentPaddingBottom: 88,

  badgeMinSize: 28,
  badgeRadius: 999,

  pullRefreshIndicatorSize: 32,
  pullRefreshIndicatorTop: 0,
  pullRefreshTriggerDistance: 72,

  bgCircleDefaultSize: 160,
  bgCirclePinkStart: `rgba(${APK_SHOWCASE_COLOR_TOKENS.accentRgb}, 0.22)`,
  bgCirclePinkEnd: `rgba(${APK_SHOWCASE_COLOR_TOKENS.accentRgb}, 0)`
} as const

export const apkShellScreenStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  height: '100dvh',
  minHeight: APK_SHELL_UI.screenMinHeight,
  display: 'grid',
  placeItems: 'center',
  background: APK_SHELL_UI.outerBg,
  overflow: 'hidden',
  overflowX: 'hidden',
  overscrollBehavior: 'none',
  overscrollBehaviorY: 'none',
  boxSizing: 'border-box',
  touchAction: 'manipulation'
}

export const apkPhoneSurfaceStyle: React.CSSProperties = {
  position: 'relative',
  width: APK_SHELL_UI.phoneViewportWidth,
  minWidth: 0,
  maxWidth: APK_SHELL_UI.phoneMaxWidth,
  height: APK_SHELL_UI.phoneViewportHeight,
  minHeight: APK_SHELL_UI.screenMinHeight,
  maxHeight: '100dvh',
  margin: '0 auto',
  background: APK_SHELL_UI.pageBg,
  overflow: 'hidden',
  overflowX: 'hidden',
  overscrollBehavior: 'contain',
  overscrollBehaviorY: 'contain',
  boxSizing: 'border-box',
  touchAction: 'manipulation'
}

export const apkUnifiedBackgroundSurfaceStyle: React.CSSProperties = {
  ...apkPhoneSurfaceStyle,
  width: APK_SHELL_UI.phoneViewportWidth,
  minWidth: 0,
  maxWidth: APK_SHELL_UI.phoneMaxWidth,
  height: '100dvh',
  minHeight: '100dvh',
  maxHeight: '100dvh',
  background: APK_SHELL_UI.pageBg,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}
export const apkWhiteCardStyle: React.CSSProperties = {
  border: 0,
  borderRadius: APK_SHELL_UI.whiteCardRadius,
  padding: `${APK_SHELL_UI.whiteCardPaddingY}px ${APK_SHELL_UI.whiteCardPaddingX}px`,
  background: NDJC_UI_COLORS.cardBackground,
  boxShadow: APK_SHELL_UI.whiteCardShadow
}

export function apkBackButtonStyle(
  pressed = false,
  iconOnly = false,
  iconTint: string = '#111111'
): React.CSSProperties {
  const resolvedIconTint = iconTint

  return {
    width: APK_SHELL_UI.backButtonSize,
    height: APK_SHELL_UI.backButtonSize,
    minWidth: APK_SHELL_UI.backButtonSize,
    minHeight: APK_SHELL_UI.backButtonSize,
    border: 0,
    borderRadius: APK_SHELL_UI.backButtonRadius,
    padding: 0,
    display: 'grid',
    placeItems: 'center',
    color: pressed ? '#000000' : resolvedIconTint,
    background: APK_SHELL_UI.transparent,
    boxShadow: 'none',
    backdropFilter: 'none',
    WebkitBackdropFilter: 'none',
    fontSize: iconOnly ? 24 : APK_SHELL_UI.backButtonIconSize,
    lineHeight: NDJC_TEXT.lineHeights.label,
    fontWeight: NDJC_TEXT.weights.heavy,
    transform: pressed ? 'scale(0.985)' : 'scale(1)',
    transformOrigin: 'center',
    transition: `color ${APK_SHELL_UI.backButtonPressedDurationMs}ms ease, transform ${APK_SHELL_UI.backButtonPressedDurationMs}ms ease`
  }
}

export const apkBackButtonIconWrapStyle: React.CSSProperties = {
  width: APK_SHELL_UI.backButtonIconSize,
  height: APK_SHELL_UI.backButtonIconSize,
  display: 'grid',
  placeItems: 'center',
  lineHeight: NDJC_TEXT.lineHeights.label
}

export const apkBackButtonTextIconStyle: React.CSSProperties = {
  display: 'block',
  color: 'currentColor',
  fontSize: APK_SHELL_UI.backButtonIconSize,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.heavy
}

export function NdjcBackArrowSvgIcon() {
  return (
    <svg
      width={APK_SHELL_UI.backButtonIconSize}
      height={APK_SHELL_UI.backButtonIconSize}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M15.5 5L8.5 12L15.5 19"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export const apkTopNavOverlayStyle: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: 0,
  zIndex: APK_SHELL_UI.topNavZ,
  padding: `calc(${APK_SHELL_UI.topNavTopPadding}px + env(safe-area-inset-top)) ${APK_SHELL_UI.topNavHorizontalPadding}px 0`,
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  pointerEvents: 'none'
}

export function apkBgCircleStyle({
  size = APK_SHELL_UI.bgCircleDefaultSize,
  offsetX = 0,
  offsetY = 0,
  colors
}: {
  size?: number | string
  offsetX?: number | string
  offsetY?: number | string
  colors?: readonly string[]
} = {}): React.CSSProperties {
  const resolvedColors = colors && colors.length >= 2
    ? colors
    : [APK_SHELL_UI.bgCirclePinkStart, APK_SHELL_UI.bgCirclePinkEnd]

  return {
    position: 'absolute',
    width: size,
    height: size,
    transform: `translate(${typeof offsetX === 'number' ? `${offsetX}px` : offsetX}, ${typeof offsetY === 'number' ? `${offsetY}px` : offsetY})`,
    borderRadius: 999,
    background: `radial-gradient(circle, ${resolvedColors.join(', ')})`,
    pointerEvents: 'none'
  }
}

export const apkPullRefreshRootStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  height: '100%',
  minHeight: 0,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  overflow: 'hidden',
  overflowX: 'hidden',
  boxSizing: 'border-box',
  touchAction: 'auto',
  overscrollBehaviorY: 'auto',
  overscrollBehaviorX: 'auto'
}

export const apkPullRefreshIndicatorWrapStyle: React.CSSProperties = {
  position: 'absolute',
  top: APK_SHELL_UI.pullRefreshIndicatorTop,
  left: 0,
  right: 0,
  zIndex: 20,
  display: 'grid',
  placeItems: 'center',
  pointerEvents: 'none'
}

export const apkPullRefreshIndicatorStyle: React.CSSProperties = {
  background: NDJC_UI_COLORS.cardBackground,
  boxShadow: APK_SHELL_UI.whiteCardShadow
}

export const apkPullRefreshHintStyle: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  zIndex: 21,
  height: 56,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start',
  pointerEvents: 'none',
  overflow: 'hidden'
}

export const apkPullRefreshHintPillStyle: React.CSSProperties = {
  minHeight: 24,
  padding: 0,
  borderRadius: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  boxShadow: 'none',
  color: 'rgba(0, 0, 0, 0.72)',
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.medium,
  whiteSpace: 'nowrap',
  backdropFilter: 'none',
  WebkitBackdropFilter: 'none',
  transform: 'translateY(-120%)',
  transition: 'transform 180ms ease-out, opacity 180ms ease-out',
  willChange: 'transform, opacity'
}

export const apkHomeEntryOverlayStyle: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: 0,
  zIndex: APK_SHELL_UI.topNavZ,
  padding: `calc(${APK_SHELL_UI.homeEntryVerticalPadding}px + env(safe-area-inset-top)) ${APK_SHELL_UI.homeEntryHorizontalPadding}px 0`,
  display: 'flex',
  justifyContent: 'flex-end',
  alignItems: 'center',
  gap: 10,
  pointerEvents: 'none'
}

export const apkScreenHeaderStyle: React.CSSProperties = {
  background: NDJC_UI_COLORS.navigationBackground,
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  padding: `calc(${APK_SHELL_UI.topNavTopPadding}px + env(safe-area-inset-top)) ${APK_SHELL_UI.topNavHorizontalPadding}px ${APK_SHELL_UI.topNavToCardSpacing}px`,
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkTitleBlockStyle: React.CSSProperties = {
  padding: `0 ${APK_SHELL_UI.titleBlockPaddingX}px`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  gap: APK_SHELL_UI.titleBlockGap,
  alignItems: 'center'
}

export const apkScreenContentStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  padding: `${APK_SHELL_UI.contentPaddingTop}px ${APK_SHELL_UI.contentPaddingX}px ${APK_SHELL_UI.contentPaddingBottom}px`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 14,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const APK_HOME_PAGE_UI = {
  controlsGap: 4,
  chipsToListGap: 12,
  screenHorizontalPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  screenVerticalPadding: 8,
  chipRowHorizontalPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  listItemSpacing: 12,
  floatingBottomBarReserve: 84,
  extraBottomSpacer: 16,
  homeBottomPadding: 72,
  heroCircleSize: 0,
  heroCircleLeftOffsetX: -100,
  heroCircleLeftOffsetY: -40,
  heroCircleRightOffsetX: 100,
  heroCircleRightOffsetY: 500,
  heroCircleLeftColors: ['rgba(179, 123, 255, 1)', 'rgba(142, 92, 255, 0)'],
  heroCircleRightColors: ['rgba(142, 92, 255, 1)', 'rgba(142, 92, 255, 0)']
} as const

export const APK_PAGE_SHELL_UI = {
  screenPadding: APK_SHELL_UI.whiteCardScreenPadding,
  topCardOffset: APK_SHELL_UI.whiteCardTopOffset,

  tabBottomReserve: APK_HOME_PAGE_UI.floatingBottomBarReserve,
  noBottomBarReserve: 32,
  stickyActionReserve: 72,

  normalGap: 10,
  cardGap: 12
} as const

export const apkHomeRootStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  height: '100%',
  minHeight: 0,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  alignContent: 'start',
  background: 'transparent',
  overflow: 'hidden',
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeControlsStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  paddingTop: 11,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignContent: 'start',
  gap: 0,
  zIndex: 2,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeControlsGapStyle: React.CSSProperties = {
  height: APK_HOME_PAGE_UI.controlsGap + 2
}

export const apkHomeTagsWrapStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  padding: `0 ${APK_HOME_PAGE_UI.chipRowHorizontalPadding}px ${APK_HOME_PAGE_UI.controlsGap}px`,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeSortWrapStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  padding: `0 ${APK_HOME_PAGE_UI.chipRowHorizontalPadding}px ${APK_HOME_PAGE_UI.controlsGap}px`,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeCategoryWrapStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  padding: `${APK_HOME_PAGE_UI.controlsGap + 2}px ${APK_HOME_PAGE_UI.chipRowHorizontalPadding}px ${APK_HOME_PAGE_UI.chipsToListGap}px`,
  overflowX: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeListStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  minHeight: 0,
  height: '100%',
  padding: `0 ${APK_PAGE_SHELL_UI.screenPadding}px calc(${APK_HOME_PAGE_UI.screenVerticalPadding}px + var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, ${APK_PAGE_SHELL_UI.tabBottomReserve}px))`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignContent: 'start',
  gap: APK_HOME_PAGE_UI.listItemSpacing,
  overflowY: 'auto',
  overflowX: 'hidden',
  WebkitOverflowScrolling: 'touch',
  zIndex: 2,
  boxSizing: 'border-box'
}

export const apkHomeGridRowStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: APK_HOME_PAGE_UI.listItemSpacing,
  alignItems: 'stretch',
  boxSizing: 'border-box'
}

export const apkHomeGridPlaceholderStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  overflow: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeBottomBarHostStyle: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: 'auto',
  bottom: 0,
  width: '100%',
  height: 'calc(49px + env(safe-area-inset-bottom))',
  zIndex: 100,
  pointerEvents: 'none',
  boxSizing: 'border-box'
}

export const apkHomeEmptyWrapStyle: React.CSSProperties = {
  minHeight: 0,
  height: '100%',
  padding: `0 ${APK_PAGE_SHELL_UI.screenPadding}px var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, ${APK_PAGE_SHELL_UI.tabBottomReserve}px)`,
  display: 'grid',
  placeItems: 'center',
  zIndex: 2
}

export const apkHomeRefreshIndicatorWrapStyle: React.CSSProperties = {
  position: 'absolute',
  top: 'calc(8px + env(safe-area-inset-top))',
  left: 0,
  right: 0,
  zIndex: 30,
  display: 'grid',
  placeItems: 'center',
  pointerEvents: 'none'
}
export function NdjcSystemBars({
  color = APK_SHELL_UI.pageBg,
  darkIcons = true,
  navigationBarColor,
  lightNavIcons,
  decorFitsSystemWindows
}: {
  color?: string
  darkIcons?: boolean
  navigationBarColor?: string | null
  lightNavIcons?: boolean | null
  decorFitsSystemWindows?: boolean | null
}) {
  return (
    <div
      className="ndjc-system-bars"
      data-dark-icons={darkIcons ? 'true' : 'false'}
      data-light-nav-icons={lightNavIcons == null ? undefined : lightNavIcons ? 'true' : 'false'}
      data-decor-fits-system-windows={decorFitsSystemWindows == null ? undefined : decorFitsSystemWindows ? 'true' : 'false'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        background: navigationBarColor || color,
        pointerEvents: 'none'
      }}
      aria-hidden="true"
    />
  )
}

export function NdjcSystemBarsTransparent({
  darkIcons = true
}: {
  darkIcons?: boolean
}) {
  return (
    <NdjcSystemBars
      color={APK_SHELL_UI.transparent}
      darkIcons={darkIcons}
      decorFitsSystemWindows={false}
    />
  )
}

export function isNdjcInteractivePointerTarget(target: EventTarget | null): boolean {
  const element = target instanceof HTMLElement ? target : null
  if (!element) return false

  return Boolean(
    element.closest(
      [
        'button',
        'input',
        'textarea',
        'select',
        'a',
        'label',
        'summary',
        '[role="button"]',
        '[role="link"]',
        '[contenteditable="true"]',
        '[data-ndjc-interactive="true"]',
        '.ndjc-bottom-bar',
        '.ndjc-bottom-bar *',
        '.ndjc-filter-bottom-sheet',
        '.ndjc-filter-bottom-sheet *',
        '.ndjc-home-style-media-card',
        '.ndjc-home-style-media-card *',
        '.ndjc-top-search',
        '.ndjc-top-search *',
        '.ndjc-sheet-backdrop',
        '.ndjc-sheet-backdrop *',
        '.ndjc-chat-input',
        '.ndjc-chat-input *'
      ].join(',')
    )
  )
}

export function shouldSkipNdjcPullRefreshPointer(event: React.PointerEvent<HTMLElement>): boolean {
  if (event.pointerType === 'touch' || event.pointerType === 'pen') return true
  return isNdjcInteractivePointerTarget(event.target)
}

export function getNdjcKeyboardViewportHeightPx(): number {
  if (typeof window === 'undefined') return 0

  const layoutHeight = Math.max(0, Math.round(window.innerHeight || 0))
  const visualViewport = window.visualViewport

  if (!visualViewport) return layoutHeight

  const visualHeight = Math.max(0, Math.round(visualViewport.height || 0))

  if (visualHeight > 0) return visualHeight

  return layoutHeight
}

export function getNdjcVisualViewportOffsetTopPx(): number {
  if (typeof window === 'undefined') return 0

  const visualViewport = window.visualViewport
  if (!visualViewport) return 0

  const offsetTop = Math.max(0, Math.round(visualViewport.offsetTop || 0))

  return offsetTop
}

export function syncNdjcKeyboardViewportCssVars(): void {
  if (typeof document === 'undefined') return

  const viewportHeight = getNdjcKeyboardViewportHeightPx()
  const viewportOffsetTop = getNdjcVisualViewportOffsetTopPx()

  document.documentElement.style.setProperty(
    '--ndjc-stable-viewport-height',
    `${Math.max(0, viewportHeight)}px`
  )

  document.documentElement.style.setProperty(
    '--ndjc-visual-viewport-offset-top',
    `${Math.max(0, viewportOffsetTop)}px`
  )

  document.documentElement.style.setProperty(
    '--ndjc-keyboard-inset',
    '0px'
  )

  window.dispatchEvent(
    new CustomEvent('ndjc:keyboard-viewport-change', {
      detail: {
        viewportHeight: Math.max(0, viewportHeight),
        viewportOffsetTop: Math.max(0, viewportOffsetTop)
      }
    })
  )
}

export function clearNdjcKeyboardViewportCssVars(): void {
  if (typeof document === 'undefined') return

  document.documentElement.style.removeProperty('--ndjc-stable-viewport-height')
  document.documentElement.style.removeProperty('--ndjc-visual-viewport-offset-top')
  document.documentElement.style.removeProperty('--ndjc-keyboard-inset')
}

export function NdjcChatKeyboardDebugPanel(): React.ReactElement | null {
  const [mounted, setMounted] = React.useState(false)
  const [snapshot, setSnapshot] = React.useState({
    scrollY: 0,
    docTop: 0,
    bodyTop: 0,
    innerHeight: 0,
    vvHeight: 0,
    vvOffsetTop: 0,
    vvOffsetLeft: 0,
    vvPageTop: 0,
    cssHeight: '',
    cssOffsetTop: '',
    shellTop: 0,
    shellHeight: 0,
    scaffoldTop: 0,
    scaffoldHeight: 0,
    footerTop: 0,
    footerHeight: 0,
    topBarTop: 0,
    topBarHeight: 0,
    panelTop: 8,
    panelLeft: 8
  })

  React.useEffect(() => {
    setMounted(true)
  }, [])

  React.useEffect(() => {
    if (typeof window === 'undefined') return
    if (typeof document === 'undefined') return

    const read = () => {
      const root = document.documentElement
      const body = document.body
      const visualViewport = window.visualViewport
      const shell = document.querySelector('.ndjc-chat-keyboard-shell')
      const scaffold = document.querySelector('.ndjc-conversation-page-scaffold')
      const footer = document.querySelector('.ndjc-conversation-footer')
      const topBar = document.querySelector('.ndjc-conversation-top-surface')

      const shellRect = shell?.getBoundingClientRect()
      const scaffoldRect = scaffold?.getBoundingClientRect()
      const footerRect = footer?.getBoundingClientRect()
      const topBarRect = topBar?.getBoundingClientRect()

      const visualOffsetTop = Math.round(visualViewport?.offsetTop || 0)
      const visualOffsetLeft = Math.round(visualViewport?.offsetLeft || 0)

      setSnapshot({
        scrollY: Math.round(window.scrollY || 0),
        docTop: Math.round(root.scrollTop || 0),
        bodyTop: Math.round(body.scrollTop || 0),
        innerHeight: Math.round(window.innerHeight || 0),
        vvHeight: Math.round(visualViewport?.height || 0),
        vvOffsetTop: visualOffsetTop,
        vvOffsetLeft: visualOffsetLeft,
        vvPageTop: Math.round(visualViewport?.pageTop || 0),
        cssHeight: root.style.getPropertyValue('--ndjc-stable-viewport-height') || '',
        cssOffsetTop: root.style.getPropertyValue('--ndjc-visual-viewport-offset-top') || '',
        shellTop: Math.round(shellRect?.top || 0),
        shellHeight: Math.round(shellRect?.height || 0),
        scaffoldTop: Math.round(scaffoldRect?.top || 0),
        scaffoldHeight: Math.round(scaffoldRect?.height || 0),
        footerTop: Math.round(footerRect?.top || 0),
        footerHeight: Math.round(footerRect?.height || 0),
        topBarTop: Math.round(topBarRect?.top || 0),
        topBarHeight: Math.round(topBarRect?.height || 0),
        panelTop: Math.max(8, visualOffsetTop + 8),
        panelLeft: Math.max(8, visualOffsetLeft + 8)
      })
    }

    read()

    const timerId = window.setInterval(read, 100)

    window.addEventListener('scroll', read, true)
    window.addEventListener('resize', read)
    window.visualViewport?.addEventListener('resize', read)
    window.visualViewport?.addEventListener('scroll', read)

    return () => {
      window.clearInterval(timerId)
      window.removeEventListener('scroll', read, true)
      window.removeEventListener('resize', read)
      window.visualViewport?.removeEventListener('resize', read)
      window.visualViewport?.removeEventListener('scroll', read)
    }
  }, [])

  if (!mounted) return null
  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      style={{
        position: 'fixed',
        left: snapshot.panelLeft,
        top: snapshot.panelTop,
        zIndex: 2147483647,
        maxWidth: 280,
        padding: '10px 12px',
        borderRadius: 8,
        background: 'rgba(0, 0, 0, 0.82)',
        color: '#00ff7f',
        fontSize: NDJC_TEXT.sizes.small,
        lineHeight: NDJC_TEXT.lineHeights.small,
        fontFamily: 'inherit',
        pointerEvents: 'none',
        whiteSpace: 'pre-wrap'
      }}
    >
      {`scrollY: ${snapshot.scrollY}
docTop: ${snapshot.docTop}
bodyTop: ${snapshot.bodyTop}
innerH: ${snapshot.innerHeight}
vvH: ${snapshot.vvHeight}
vvOff: ${snapshot.vvOffsetTop}
vvLeft: ${snapshot.vvOffsetLeft}
vvPage: ${snapshot.vvPageTop}
cssH: ${snapshot.cssHeight}
cssOff: ${snapshot.cssOffsetTop}
shellTop: ${snapshot.shellTop}
shellH: ${snapshot.shellHeight}
scaffoldTop: ${snapshot.scaffoldTop}
scaffoldH: ${snapshot.scaffoldHeight}
topBarTop: ${snapshot.topBarTop}
topBarH: ${snapshot.topBarHeight}
footerTop: ${snapshot.footerTop}
footerH: ${snapshot.footerHeight}`}
    </div>,
    document.body
  )
}

export const NDJC_TOP_SCROLL_FADE_MASK_HEIGHT = 220
export const NDJC_TOP_SCROLL_FADE_MASK_COLOR = '#eef4f2'
export const NDJC_TOP_SCROLL_FADE_MASK_TRANSPARENT_COLOR = 'rgba(238, 244, 242, 0)'

export function NdjcTopScrollFadeMask({
  height = NDJC_TOP_SCROLL_FADE_MASK_HEIGHT,
  className,
  color = NDJC_TOP_SCROLL_FADE_MASK_COLOR,
  transparentColor = NDJC_TOP_SCROLL_FADE_MASK_TRANSPARENT_COLOR,
  solidRatio = 0.58,
  style
}: {
  height?: number | string
  className?: string
  color?: string
  transparentColor?: string
  solidRatio?: number
  style?: React.CSSProperties
}) {
  const resolvedHeight = typeof height === 'number'
    ? `${Math.max(0, height)}px`
    : height

  const resolvedSolidRatio = Math.min(0.92, Math.max(0.08, solidRatio))
  const solidStopPercent = Math.round(resolvedSolidRatio * 100)

  return (
    <div
      className={cx('ndjc-top-scroll-fade-mask', className)}
      data-web-equivalent="top-scroll-fade-mask"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: resolvedHeight,
        pointerEvents: 'none',
        background: `linear-gradient(to bottom, ${color} 0%, ${color} ${solidStopPercent}%, ${transparentColor} 100%)`,
        ...style
      }}
      aria-hidden="true"
    />
  )
}

export function NdjcWhiteCard({
  children,
  className,
  style
}: {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <section
      className={cx('ndjc-white-card', className)}
      style={{
        ...apkWhiteCardStyle,
        ...style
      }}
    >
      {children}
    </section>
  )
}

export function NdjcHomeOutlineIcon({
  color = '#111111'
}: {
  color?: string
}) {
  return (
    <svg
      width={APK_SHELL_UI.backButtonIconSize}
      height={APK_SHELL_UI.backButtonIconSize}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M4.5 10.75L12 4.5l7.5 6.25"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.75 10.75V19.25H10.25V15.25H13.75V19.25H17.25V10.75"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function NdjcCardBackButton({
  onClick,
  label = 'Back',
  icon,
  iconOnly = false,
  iconTint = '#111111',
  imageSurface = false
}: {
  onClick?: () => void
  label?: string
  icon?: React.ReactNode
  iconOnly?: boolean
  iconTint?: string
  imageSurface?: boolean
}) {
  const [pressed, setPressed] = React.useState(false)
  const resolvedIcon = icon || <NdjcBackArrowSvgIcon />

  return (
    <button
      type="button"
      className={cx('ndjc-card-back-button', iconOnly && 'is-icon-only')}
      style={{
        ...apkBackButtonStyle(pressed, iconOnly, iconTint),
        cursor: onClick ? 'pointer' : 'default'
      }}
      disabled={!onClick}
      onPointerDown={() => {
        if (onClick) setPressed(true)
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onClick={onClick}
      aria-label={label}
    >
      <span style={imageSurface ? {
        ...apkBackButtonIconWrapStyle,
        width: 32,
        height: 32,
        borderRadius: '50%',
        background: 'rgba(255, 255, 255, 0.92)'
      } : apkBackButtonIconWrapStyle}>
        {resolvedIcon}
      </span>
    </button>
  )
}
export function NdjcTopNavOverlay({
  onBack,
  onHome
}: {
  onBack?: () => void
  onHome?: () => void
}) {
  return (
    <nav
      className="ndjc-top-nav-overlay"
      style={apkTopNavOverlayStyle}
      aria-label="Page navigation"
    >
      <span style={{ pointerEvents: 'auto' }}>
        <NdjcCardBackButton onClick={onBack || onHome} label="Back" icon={<NdjcBackArrowSvgIcon />} iconTint="#111111" />
      </span>

      <span style={{ pointerEvents: 'auto' }}>
        <NdjcCardBackButton onClick={onHome} label="Home" icon={<NdjcHomeOutlineIcon color="#111111" />} iconTint="#111111" />
      </span>
    </nav>
  )
}



export function NdjcSpinner({
  size = 18,
  stroke = 2,
  tone = 'primary',
  className,
  style
}: {
  size?: number
  stroke?: number
  tone?: 'primary' | 'light' | 'danger'
  className?: string
  style?: React.CSSProperties
}) {
  const trackColor = tone === 'light'
    ? 'rgba(255, 255, 255, 0.42)'
    : tone === 'danger'
      ? 'rgba(220, 38, 38, 0.22)'
      : `rgba(${APK_SHOWCASE_COLOR_TOKENS.primaryRgb}, 0.25)`

  const activeColor = tone === 'light'
    ? '#ffffff'
    : tone === 'danger'
      ? '#e53935'
      : APK_SHELL_UI.green

  return (
    <span
      className={cx('ndjc-spinner', className)}
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        border: `${stroke}px solid ${trackColor}`,
        borderTopColor: activeColor,
        display: 'inline-block',
        flexShrink: 0,
        animation: 'ndjcSpinnerRotate 780ms linear infinite',
        ...style
      }}
      aria-hidden="true"
    />
  )
}

export const APK_HOME_NAV_UI = {
  topBarHorizontalPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  topBarTopPadding: 8,
  topBarBottomPadding: 0,
  topBannerHeight: 48,
  topBannerRadius: 999,
  topBannerGradientTop: '#ffffff',
  topBannerGradientBottom: '#ffffff',
  topBannerInnerPaddingX: 16,
  topBannerInnerPaddingY: 4,
  searchBarHeight: 40,
  searchIconSize: 18,
  searchTextStartSpacing: 8,
  searchTextColor: '#111111',
  searchPlaceholderColor: '#8A94A6',
  searchFontSize: NDJC_TEXT.sizes.body,
  profileButtonSize: 32,
  profileIconSize: 21,
  profileButtonBg: 'transparent',

  bottomBarHeight: 48,
  bottomBarDividerColor: NDJC_UI_COLORS.border,
  bottomBarBg: NDJC_UI_COLORS.navigationBackground,
  bottomBarPaddingX: 12,
  bottomBarGap: 8,
  bottomTabRadius: 14,
  bottomTabPaddingX: 8,
  bottomTabPaddingY: 2,
  bottomTabIconSize: 22,
  bottomTabIconLabelGap: 1,
  bottomTabDotSize: 6,
  bottomTabDotOffsetX: 3,
  bottomTabLabelSize: NDJC_TEXT.sizes.label,
  bottomTabActiveColor: NDJC_UI_COLORS.accent,
  bottomTabInactiveColor: NDJC_UI_COLORS.mutedControlText,
  bottomTabDotColor: NDJC_GLOBAL_UI_TOKENS.colors.danger
} as const

export function NdjcStorefrontIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.9 8.89 20.85 4.17C20.65 3.49 20.06 3 19.36 3H4.64c-.7 0-1.29.49-1.49 1.17L2.1 8.89c-.25 1.12.01 2.28.7 3.17V20c0 .55.45 1 1 1h16.4c.55 0 1-.45 1-1v-7.94c.69-.89.95-2.05.7-3.17ZM12 10c0 1.1-.9 2-2 2s-2-.9-2-2h4Zm4 0c0 1.1-.9 2-2 2s-2-.9-2-2h4Zm-8 0c0 1.1-.9 2-2 2s-2-.9-2-2h4Zm12 0c0 1.1-.9 2-2 2s-2-.9-2-2h4ZM5 19v-6.03c.34.03.67.03 1 0 .77 0 1.48-.26 2-.69.52.43 1.23.69 2 .69s1.48-.26 2-.69c.52.43 1.23.69 2 .69s1.48-.26 2-.69c.52.43 1.23.69 2 .69.33.03.66.03 1 0V19H5Z" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.9 8.89 20.85 4.17C20.65 3.49 20.06 3 19.36 3H4.64c-.7 0-1.29.49-1.49 1.17L2.1 8.89c-.25 1.12.01 2.28.7 3.17V20c0 .55.45 1 1 1h16.4c.55 0 1-.45 1-1v-7.94c.69-.89.95-2.05.7-3.17ZM4.64 5h14.72l.89 4H3.75l.89-4ZM20 11.22c-.45.49-1.08.78-1.75.78-1.18 0-2.16-.84-2.25-2h-2c-.09 1.16-1.07 2-2.25 2s-2.16-.84-2.25-2h-2c-.09 1.16-1.07 2-2.25 2-.67 0-1.3-.29-1.75-.78V19h16v-7.78Z" />
    </svg>
  )
}

export function NdjcChatBubbleIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2Z" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2Zm0 14H5.17L4 17.17V4h16v12Z" />
    </svg>
  )
}

export function NdjcBookingsIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm-7.71 14.29L7.7 13.7l1.41-1.41 2.18 2.18 5.59-5.59 1.41 1.41-7 7Z" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17 10H7v2h10v-2Zm2-7h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm0 16H5V8h14v11ZM5 6V5h14v1H5Zm12 8H7v2h10v-2Z" />
    </svg>
  )
}

export function NdjcNotificationsIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2Zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5S10.5 3.17 10.5 4v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2Z" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2Zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5S10.5 3.17 10.5 4v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2Zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6Z" />
    </svg>
  )
}

export function NdjcBookmarkIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2Z" />
      </svg>
    )
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2Zm0 15-5-2.18L7 18V5h10v13Z" />
    </svg>
  )
}

export const apkBottomBarStyle: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 100,
  pointerEvents: 'auto',
  width: '100%',
  minHeight: `calc(${APK_HOME_NAV_UI.bottomBarHeight}px + env(safe-area-inset-bottom))`,
  padding: '0 0 env(safe-area-inset-bottom)',
  display: 'grid',
  gridTemplateRows: `1px ${APK_HOME_NAV_UI.bottomBarHeight}px`,
  background: APK_HOME_NAV_UI.bottomBarBg,
  borderTop: 0,
  borderRadius: 0,
  boxShadow: 'none',
  boxSizing: 'border-box',
  overflow: 'hidden',
  backdropFilter: 'none',
  WebkitBackdropFilter: 'none'
}

export const apkBottomBarDividerStyle: React.CSSProperties = {
  width: '100%',
  height: 1,
  background: APK_HOME_NAV_UI.bottomBarDividerColor
}

export const apkBottomBarRowStyle: React.CSSProperties = {
  width: '100%',
  height: APK_HOME_NAV_UI.bottomBarHeight,
  padding: `0 ${APK_HOME_NAV_UI.bottomBarPaddingX}px`,
  display: 'grid',
  gridTemplateColumns: 'repeat(var(--ndjc-bottom-tab-count, 5), minmax(0, 1fr))',
  gap: 0,
  alignItems: 'center',
  boxSizing: 'border-box'
}

export function apkBottomTabStyle(active?: boolean): React.CSSProperties {
  return {
    position: 'relative',
    width: '100%',
    height: APK_HOME_NAV_UI.bottomBarHeight,
    minHeight: APK_HOME_NAV_UI.bottomBarHeight,
    border: 0,
    borderRadius: APK_HOME_NAV_UI.bottomTabRadius,
    padding: `${APK_HOME_NAV_UI.bottomTabPaddingY}px ${APK_HOME_NAV_UI.bottomTabPaddingX}px`,
    display: 'grid',
    gridTemplateRows: `${APK_HOME_NAV_UI.bottomTabIconSize}px auto`,
    placeItems: 'center',
    alignContent: 'center',
    gap: APK_HOME_NAV_UI.bottomTabIconLabelGap,
    color: active ? APK_HOME_NAV_UI.bottomTabActiveColor : APK_HOME_NAV_UI.bottomTabInactiveColor,
    background: 'transparent',
    boxShadow: 'none',
    fontSize: NDJC_TEXT.sizes.small,
    lineHeight: NDJC_TEXT.lineHeights.small,
    fontWeight: active ? NDJC_TEXT.weights.medium : NDJC_TEXT.weights.medium
  }
}

export const apkBottomTabIconBoxStyle: React.CSSProperties = {
  position: 'relative',
  width: APK_HOME_NAV_UI.bottomTabIconSize,
  height: APK_HOME_NAV_UI.bottomTabIconSize,
  display: 'grid',
  placeItems: 'center',
  color: 'currentColor'
}

export const apkBottomTabIconStyle: React.CSSProperties = {
  width: APK_HOME_NAV_UI.bottomTabIconSize,
  height: APK_HOME_NAV_UI.bottomTabIconSize,
  display: 'grid',
  placeItems: 'center',
  color: 'currentColor',
  fontSize: APK_HOME_NAV_UI.bottomTabIconSize,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.bold
}

export const apkBottomTabDotStyle: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  right: -APK_HOME_NAV_UI.bottomTabDotOffsetX,
  width: APK_HOME_NAV_UI.bottomTabDotSize,
  height: APK_HOME_NAV_UI.bottomTabDotSize,
  borderRadius: 999,
  background: APK_HOME_NAV_UI.bottomTabDotColor
}

export const apkBottomTabLabelStyle: React.CSSProperties = {
  maxWidth: '100%',
  color: 'currentColor',
  fontSize: APK_HOME_NAV_UI.bottomTabLabelSize,
  lineHeight: NDJC_TEXT.lineHeights.small,
  fontWeight: 'inherit',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis'
}

export function NdjcBottomTabVertical({
  icon,
  label,
  active,
  showDot = false,
  onClick
}: {
  icon: React.ReactNode
  label: string
  active?: boolean
  showDot?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-bottom-tab', active && 'is-active')}
      style={apkBottomTabStyle(active)}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
    >
      <span className="ndjc-bottom-tab-icon-box" style={apkBottomTabIconBoxStyle}>
        <span className="ndjc-bottom-tab-icon" style={apkBottomTabIconStyle}>
          {icon}
        </span>

        {showDot ? (
          <span className="ndjc-bottom-tab-dot" style={apkBottomTabDotStyle} aria-hidden="true" />
        ) : null}
      </span>

      <strong className="ndjc-bottom-tab-label" style={apkBottomTabLabelStyle}>
        {label}
      </strong>
    </button>
  )
}

export function ShowcaseBottomBar({
  actions,
  activeTab,
  showAppointments = false,
  showChatDot = false,
  showBookingsDot = false,
  showAnnouncementsDot = false
}: {
  actions: BottomActions
  activeTab: ShowcaseBottomBarTab | null
  showAppointments?: boolean
  showChatDot?: boolean
  showBookingsDot?: boolean
  showAnnouncementsDot?: boolean
}) {
  const tabs = [
    {
      key: 'Store' as const,
      label: 'Store',
      icon: <NdjcStorefrontIcon />,
      activeIcon: <NdjcStorefrontIcon filled />,
      showDot: false,
      onClick: actions.onOpenStoreProfileView
    },
    {
      key: 'Chat' as const,
      label: 'Chat',
      icon: <NdjcChatBubbleIcon />,
      activeIcon: <NdjcChatBubbleIcon filled />,
      showDot: showChatDot,
      onClick: actions.onOpenChat
    },
...(showAppointments
  ? [
      {
        key: 'Appointments' as const,
        label: 'Bookings',
        icon: <NdjcBookingsIcon />,
        activeIcon: <NdjcBookingsIcon filled />,
        showDot: showBookingsDot,
        onClick: actions.onOpenCustomerBookings
      }
    ]
  : []),
    {
      key: 'Announcements' as const,
      label: 'Updates',
      icon: <NdjcNotificationsIcon />,
      activeIcon: <NdjcNotificationsIcon filled />,
      showDot: showAnnouncementsDot,
      onClick: actions.onOpenAnnouncements
    },
    {
      key: 'Favorites' as const,
      label: 'Saved',
      icon: <NdjcBookmarkIcon />,
      activeIcon: <NdjcBookmarkIcon filled />,
      showDot: false,
      onClick: actions.onOpenFavorites
    }
  ]

  return (
    <nav className="ndjc-bottom-bar" style={apkBottomBarStyle} aria-label="Showcase navigation">
      <div className="ndjc-bottom-bar-divider" style={apkBottomBarDividerStyle} aria-hidden="true" />

      <div
        className="ndjc-bottom-bar-row"
        style={{
          ...apkBottomBarRowStyle,
          ['--ndjc-bottom-tab-count' as string]: tabs.length
        }}
      >
        {tabs.map(tab => {
          const active = activeTab === tab.key

          return (
            <NdjcBottomTabVertical
              key={tab.key}
              icon={active ? tab.activeIcon : tab.icon}
              label={tab.label}
              active={active}
              showDot={tab.showDot}
              onClick={tab.onClick}
            />
          )
        })}
      </div>
    </nav>
  )
}

export function ShowcaseBottomBarHost({
  children,
  actions,
  activeTab = null,
  showAppointments = false,
  showChatDot = false,
  showBookingsDot = false,
  showAnnouncementsDot = false
}: {
  children: React.ReactNode
  actions: BottomActions
  activeTab?: ShowcaseBottomBarTab | null
  showAppointments?: boolean
  showChatDot?: boolean
  showBookingsDot?: boolean
  showAnnouncementsDot?: boolean
}) {
  const bottomBar = (
    <ShowcaseBottomBar
      actions={actions}
      activeTab={activeTab}
      showAppointments={showAppointments}
      showChatDot={showChatDot}
      showBookingsDot={showBookingsDot}
      showAnnouncementsDot={showAnnouncementsDot}
    />
  )

  return (
    <NdjcBottomBarHostContext.Provider value={bottomBar}>
      {children}
    </NdjcBottomBarHostContext.Provider>
  )
}

export function ScreenScaffold({
  title,
  subtitle,
  actions,
  children,
  bottomActions,
  activeTab,
  badgeCount
}: {
  title: string
  subtitle?: string
  actions?: BackHomeActions
  children: React.ReactNode
  bottomActions?: BottomActions
  activeTab?: ShowcaseBottomBarTab
  badgeCount?: number
}) {
  return (
    <main className="ndjc-screen" style={apkShellScreenStyle}>
      <section className="ndjc-phone-surface" style={apkPhoneSurfaceStyle}>
        <header className="ndjc-screen-header" style={apkScreenHeaderStyle}>
          <button
            type="button"
            className="ndjc-top-icon-button"
            style={{
              ...apkBackButtonStyle,
              visibility: actions?.onBack || actions?.onBackToHome ? 'visible' : 'hidden',
              pointerEvents: actions?.onBack || actions?.onBackToHome ? 'auto' : 'none',
              ...NDJC_TEXT_STYLES.button
            }}
            onClick={actions?.onBack || actions?.onBackToHome}
            aria-label="Back"
          >
            ←
          </button>

          <button
            type="button"
            className="ndjc-top-icon-button"
            style={{
              ...apkBackButtonStyle,
              visibility: actions?.onBackToHome ? 'visible' : 'hidden',
              pointerEvents: actions?.onBackToHome ? 'auto' : 'none',
              ...NDJC_TEXT_STYLES.button
            }}
            onClick={actions?.onBackToHome}
            aria-label="Home"
          >
            ⌂
          </button>
        </header>

        <section className="ndjc-title-block" style={apkTitleBlockStyle}>
          <div
            style={{
              minWidth: 0,
              display: 'grid',
              gap: APK_SHELL_UI.titleBlockGap
            }}
          >
            <h1
              style={{
                margin: 0,
                color: NDJC_UI_COLORS.titleText,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                ...NDJC_TEXT_STYLES.pageTitle
              }}
            >
              {title}
            </h1>

            {subtitle ? (
              <p
                style={{
                  margin: 0,
                  color: APK_SHELL_UI.muted,
                  fontSize: APK_SHELL_UI.subtitleSize,
                  lineHeight: APK_SHELL_UI.subtitleLineHeight,
                  fontWeight: APK_SHELL_UI.subtitleWeight
                }}
              >
                {subtitle}
              </p>
            ) : null}
          </div>

          {typeof badgeCount === 'number' ? (
            <span
              className="ndjc-badge"
              style={{
                minWidth: APK_SHELL_UI.badgeMinSize,
                height: APK_SHELL_UI.badgeMinSize,
                borderRadius: APK_SHELL_UI.badgeRadius,
                padding: '0 8px',
                display: 'grid',
                placeItems: 'center',
                color: APK_SHELL_UI.white,
                background: APK_SHELL_UI.brand,
                fontSize: NDJC_TEXT.sizes.small,
                lineHeight: NDJC_TEXT.lineHeights.small,
                fontWeight: NDJC_TEXT.weights.bold
              }}
            >
              {badgeCount}
            </span>
          ) : null}
        </section>

        <section className="ndjc-screen-content" style={apkScreenContentStyle}>
          {children}
        </section>

        {bottomActions ? (
          <ShowcaseBottomBar actions={bottomActions} activeTab={activeTab || 'Store'} />
        ) : null}
      </section>
    </main>
  )
}

export function NdjcUnifiedBackground({
  children,
  className,
  topNav,
  snackbar,
  bottomBar
}: {
  children: React.ReactNode
  className?: string
  topNav?: {
    onBack?: () => void
    onHome?: () => void
    iconOnly?: boolean
    iconTint?: string
    imageSurface?: boolean
  } | null
  snackbar?: React.ReactNode
  bottomBar?: React.ReactNode
}) {
  const contextBottomBar = React.useContext(NdjcBottomBarHostContext)
  const resolvedBottomBar: React.ReactNode = bottomBar ?? contextBottomBar
  const bottomBarHostRef = React.useRef<HTMLElement | null>(null)
  const [bottomBarHeightPx, setBottomBarHeightPx] = React.useState(0)
  const isChatKeyboardShell = typeof className === 'string' && className.includes('ndjc-chat-keyboard-shell')

  React.useLayoutEffect(() => {
    if (!isChatKeyboardShell) return
    if (typeof window === 'undefined') return

    let frameId: number | null = null
    let firstTimeoutId: number | null = null
    let secondTimeoutId: number | null = null

    const clearScheduledKeyboardViewportSync = () => {
      if (frameId != null) {
        window.cancelAnimationFrame(frameId)
        frameId = null
      }

      if (firstTimeoutId != null) {
        window.clearTimeout(firstTimeoutId)
        firstTimeoutId = null
      }

      if (secondTimeoutId != null) {
        window.clearTimeout(secondTimeoutId)
        secondTimeoutId = null
      }
    }

    const syncKeyboardViewportNow = () => {
      syncNdjcKeyboardViewportCssVars()
    }

    const syncKeyboardViewportInFrame = () => {
      frameId = null
      syncNdjcKeyboardViewportCssVars()
    }

    const syncKeyboardViewportAfterFirstDelay = () => {
      firstTimeoutId = null
      syncNdjcKeyboardViewportCssVars()
    }

    const syncKeyboardViewportAfterSecondDelay = () => {
      secondTimeoutId = null
      syncNdjcKeyboardViewportCssVars()
    }

    const scheduleSyncKeyboardViewport = () => {
      syncKeyboardViewportNow()

      if (frameId == null) {
        frameId = window.requestAnimationFrame(syncKeyboardViewportInFrame)
      }

      if (firstTimeoutId == null) {
        firstTimeoutId = window.setTimeout(syncKeyboardViewportAfterFirstDelay, 50)
      }

      if (secondTimeoutId == null) {
        secondTimeoutId = window.setTimeout(syncKeyboardViewportAfterSecondDelay, 150)
      }
    }

    scheduleSyncKeyboardViewport()

    window.visualViewport?.addEventListener('resize', scheduleSyncKeyboardViewport)
    window.visualViewport?.addEventListener('scroll', scheduleSyncKeyboardViewport)
    window.addEventListener('resize', scheduleSyncKeyboardViewport)
    window.addEventListener('orientationchange', scheduleSyncKeyboardViewport)

    return () => {
      clearScheduledKeyboardViewportSync()

      window.visualViewport?.removeEventListener('resize', scheduleSyncKeyboardViewport)
      window.visualViewport?.removeEventListener('scroll', scheduleSyncKeyboardViewport)
      window.removeEventListener('resize', scheduleSyncKeyboardViewport)
      window.removeEventListener('orientationchange', scheduleSyncKeyboardViewport)
      clearNdjcKeyboardViewportCssVars()
    }
  }, [isChatKeyboardShell])

  React.useLayoutEffect(() => {
    if (!resolvedBottomBar) {
      setBottomBarHeightPx(0)
      return
    }

    const element = bottomBarHostRef.current
    if (!element) {
      setBottomBarHeightPx(APK_PAGE_SHELL_UI.tabBottomReserve)
      return
    }

    const updateMeasuredHeight = () => {
      const nextHeight = Math.ceil(element.getBoundingClientRect().height)
      setBottomBarHeightPx(nextHeight > 0 ? nextHeight : APK_PAGE_SHELL_UI.tabBottomReserve)
    }

    updateMeasuredHeight()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateMeasuredHeight)
      return () => {
        window.removeEventListener('resize', updateMeasuredHeight)
      }
    }

    const observer = new ResizeObserver(updateMeasuredHeight)
    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [resolvedBottomBar])

  const bottomBarReservePx = resolvedBottomBar
    ? bottomBarHeightPx || APK_PAGE_SHELL_UI.tabBottomReserve
    : 0

  const screenStyleWithKeyboardInsets = {
    ...apkShellScreenStyle,
    height: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkShellScreenStyle.height,
    minHeight: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkShellScreenStyle.minHeight,
    maxHeight: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkShellScreenStyle.maxHeight,
    transform: isChatKeyboardShell
      ? 'translate3d(0, var(--ndjc-visual-viewport-offset-top, 0px), 0)'
      : apkShellScreenStyle.transform,
    transformOrigin: isChatKeyboardShell ? 'top left' : apkShellScreenStyle.transformOrigin,
    willChange: isChatKeyboardShell ? 'transform' : apkShellScreenStyle.willChange
  } as React.CSSProperties

  const unifiedBackgroundSurfaceStyleWithBottomReserve = {
    ...apkUnifiedBackgroundSurfaceStyle,
    height: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkUnifiedBackgroundSurfaceStyle.height,
    minHeight: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkUnifiedBackgroundSurfaceStyle.minHeight,
    maxHeight: isChatKeyboardShell ? 'var(--ndjc-stable-viewport-height, 100dvh)' : apkUnifiedBackgroundSurfaceStyle.maxHeight,
    [NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR]: `${bottomBarReservePx}px`,
    [NDJC_BOTTOM_BAR_RESERVE_CSS_VAR]: `${bottomBarReservePx}px`
  } as React.CSSProperties

  return (
    <main className={cx('ndjc-screen', className)} style={screenStyleWithKeyboardInsets}>
      <NdjcSystemBarsTransparent darkIcons />

      <style>
        {`
          html,
          body {
            overscroll-behavior: none;
            overscroll-behavior-y: none;
            overflow: hidden;
          }

          .ndjc-screen,
          .ndjc-phone-surface,
          .ndjc-unified-background {
            overscroll-behavior: contain;
            overscroll-behavior-y: contain;
          }

          .ndjc-unified-background,
          .ndjc-unified-background * {
            scrollbar-width: none;
          }

          .ndjc-unified-background::-webkit-scrollbar,
          .ndjc-unified-background *::-webkit-scrollbar {
            width: 0;
            height: 0;
            display: none;
          }

          .ndjc-unified-background button,
          .ndjc-unified-background a,
          .ndjc-unified-background [role="button"],
          .ndjc-unified-background input,
          .ndjc-unified-background textarea,
          .ndjc-unified-background select {
            -webkit-tap-highlight-color: transparent;
          }

          .ndjc-unified-background input[type="search"]::-webkit-search-cancel-button,
          .ndjc-unified-background input[type="search"]::-webkit-search-decoration,
          .ndjc-unified-background input[type="search"]::-webkit-search-results-button,
          .ndjc-unified-background input[type="search"]::-webkit-search-results-decoration {
            display: none;
            -webkit-appearance: none;
          }

          .ndjc-unified-background input[type="search"] {
            -webkit-appearance: none;
            appearance: none;
          }

          .ndjc-unified-background .ndjc-apk-edit-modern-input::placeholder,
          .ndjc-unified-background .ndjc-apk-edit-modern-textarea::placeholder,
          .ndjc-unified-background .ndjc-modern-input::placeholder,
          .ndjc-unified-background .ndjc-modern-textarea::placeholder {
            color: ${APK_EDIT_ITEM_UI.fieldPlaceholderColor};
            opacity: ${APK_EDIT_ITEM_UI.fieldPlaceholderOpacity};
            font-weight: ${APK_EDIT_ITEM_UI.fieldPlaceholderFontWeight};
          }

          .ndjc-unified-background .ndjc-apk-edit-modern-input::-webkit-input-placeholder,
          .ndjc-unified-background .ndjc-apk-edit-modern-textarea::-webkit-input-placeholder,
          .ndjc-unified-background .ndjc-modern-input::-webkit-input-placeholder,
          .ndjc-unified-background .ndjc-modern-textarea::-webkit-input-placeholder {
            color: ${APK_EDIT_ITEM_UI.fieldPlaceholderColor};
            opacity: ${APK_EDIT_ITEM_UI.fieldPlaceholderOpacity};
            font-weight: ${APK_EDIT_ITEM_UI.fieldPlaceholderFontWeight};
          }

          .ndjc-unified-background button {
            appearance: none;
            -webkit-appearance: none;
            outline: none;
            background-clip: padding-box;
          }

          .ndjc-unified-background button:focus,
          .ndjc-unified-background button:focus-visible,
          .ndjc-unified-background [role="button"]:focus,
          .ndjc-unified-background [role="button"]:focus-visible,
          .ndjc-unified-background a:focus,
          .ndjc-unified-background a:focus-visible {
            outline: none;
          }

          .ndjc-unified-background .ndjc-primary-action-button,
          .ndjc-unified-background .ndjc-button,
          .ndjc-unified-background .ndjc-pill-button,
          .ndjc-unified-background .ndjc-control-pill-button,
          .ndjc-unified-background .ndjc-card-back-button,
          .ndjc-unified-background .ndjc-top-icon-button,
          .ndjc-unified-background .ndjc-bottom-tab-button,
          .ndjc-unified-background .ndjc-bottom-nav-button,
          .ndjc-unified-background button[role="tab"],
          .ndjc-unified-background button[type="button"],
          .ndjc-unified-background button[type="submit"] {
            -webkit-tap-highlight-color: transparent;
            touch-action: manipulation;
            user-select: none;
            overflow: hidden;
            background-clip: padding-box;
          }

          .ndjc-unified-background .ndjc-chat-composer-field .ndjc-modern-field-control {
            border-color: ${NDJC_UI_COLORS.border} !important;
          }

          .ndjc-unified-background .ndjc-chat-composer-field:focus-within .ndjc-modern-field-control {
            border-color: ${NDJC_UI_COLORS.accent} !important;
            box-shadow: 0 0 0 2px ${NDJC_GLOBAL_UI_TOKENS.optionChip.tagBackground} !important;
          }

          .ndjc-unified-background .ndjc-conversation-body .ndjc-find-highlight,
          .ndjc-unified-background .ndjc-chat-search-results-screen .ndjc-find-highlight {
            background: ${NDJC_GLOBAL_UI_TOKENS.optionChip.tagBackground};
            color: ${NDJC_UI_COLORS.titleText};
            border-radius: 2px;
          }

          .ndjc-unified-background .ndjc-pill-button {
            transform: translateZ(0) scale(1);
            transition: transform 90ms ease-out, background 120ms ease, color 120ms ease, border-color 120ms ease, opacity 120ms ease;
            will-change: transform;
          }

          .ndjc-unified-background .ndjc-pill-button:active:not(:disabled) {
            transform: translateZ(0) scale(var(--ndjc-pill-pressed-scale, 0.92));
            filter: brightness(0.92);
            box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.20);
          }

          .ndjc-unified-background .ndjc-pill-button.ndjc-option-chip:active:not(:disabled) {
            --ndjc-option-pressed-background: var(--ndjc-option-active-selected-background, ${NDJC_GLOBAL_UI_TOKENS.optionChip.pressedBackground});
            --ndjc-option-pressed-text: ${NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText};
            filter: none;
            box-shadow: none;
          }

          .ndjc-unified-background .ndjc-workspace-scroll {
            overflow-anchor: none;
            transition: padding-top ${NDJC_WORKSPACE_MOTION.duration}ms ${NDJC_WORKSPACE_MOTION.easing};
          }

          @media (prefers-reduced-motion: reduce) {
            .ndjc-unified-background .ndjc-workspace-scroll,
            .ndjc-unified-background .ndjc-workspace-header,
            .ndjc-unified-background .ndjc-workspace-header * {
              transition-duration: 0ms !important;
              animation-duration: 0ms !important;
            }
          }

          .ndjc-unified-background * {
            -webkit-touch-callout: none;
          }

          @keyframes ndjcAdminProgressSlide {
            0% {
              transform: translateX(-120%);
            }

            55% {
              transform: translateX(65%);
            }

            100% {
              transform: translateX(260%);
            }
          }

          @keyframes ndjcAdminSyncSpinnerRotate {
            0% {
              transform: rotate(0deg);
            }

            100% {
              transform: rotate(360deg);
            }
          }

          @keyframes ndjcSpinnerRotate {
            0% {
              transform: rotate(0deg);
            }

            100% {
              transform: rotate(360deg);
            }
          }
        `}
      </style>

      <section
        className="ndjc-phone-surface ndjc-unified-background"
        style={unifiedBackgroundSurfaceStyleWithBottomReserve}
        onPointerDown={event => {
          if (isNdjcInteractivePointerTarget(event.target)) return
          ;(document.activeElement as HTMLElement | null)?.blur?.()
        }}
      >
        {topNav ? (
          <nav className="ndjc-top-nav-overlay" style={apkTopNavOverlayStyle} aria-label="Page navigation">
            <span style={{ pointerEvents: 'auto' }}>
              {topNav.onBack ? (
                <NdjcCardBackButton
                  onClick={topNav.onBack}
                  iconOnly={topNav.iconOnly}
                  iconTint={topNav.iconTint}
                  imageSurface={topNav.imageSurface}
                />
              ) : (
                <span
                  style={{
                    width: APK_SHELL_UI.topNavButtonSlotSize,
                    height: APK_SHELL_UI.topNavButtonSlotSize,
                    display: 'block'
                  }}
                  aria-hidden="true"
                />
              )}
            </span>

            <span style={{ pointerEvents: 'auto' }}>
              {topNav.onHome ? (
<NdjcCardBackButton
  onClick={topNav.onHome}
  label="Home"
  icon={<NdjcHomeOutlineIcon color={topNav.iconTint || '#111111'} />}
  iconOnly={topNav.iconOnly}
  iconTint={topNav.iconTint || '#111111'}
  imageSurface={topNav.imageSurface}
/>
              ) : (
                <span
                  style={{
                    width: APK_SHELL_UI.topNavButtonSlotSize,
                    height: APK_SHELL_UI.topNavButtonSlotSize,
                    display: 'block'
                  }}
                  aria-hidden="true"
                />
              )}
            </span>
          </nav>
        ) : null}

        {children}

        {snackbar}

        {resolvedBottomBar ? (
          <section
            ref={bottomBarHostRef}
            className="ndjc-bottom-bar-overlay-host"
            data-web-equivalent="bottom-bar-host"
            style={apkHomeBottomBarHostStyle}
          >
            {resolvedBottomBar}
          </section>
        ) : null}
      </section>
    </main>
  )
}

export function BgCircle({
  className,
  size = APK_SHELL_UI.bgCircleDefaultSize,
  offsetX = 0,
  offsetY = 0,
  colors
}: {
  className?: string
  size?: number | string
  offsetX?: number | string
  offsetY?: number | string
  colors?: readonly string[]
}) {
  return (
    <span
      className={cx('ndjc-bg-circle', className)}
      style={apkBgCircleStyle({ size, offsetX, offsetY, colors })}
      aria-hidden="true"
    />
  )
}

export function NdjcPullRefreshHintSpinner() {
  const bars = Array.from({ length: 12 }, (_, index) => index)

  return (
    <span
      className="ndjc-pull-refresh-hint-spinner"
      aria-hidden="true"
      style={{
        position: 'relative',
        width: 16,
        height: 16,
        display: 'inline-block',
        flexShrink: 0,
        animation: 'ndjcSpinnerRotate 0.85s steps(12, end) infinite'
      }}
    >
      {bars.map((index) => (
        <span
          key={index}
          style={{
            position: 'absolute',
            left: '50%',
            top: 1,
            width: 2,
            height: 4,
            borderRadius: 999,
            background: APK_SHOWCASE_COLOR_TOKENS.primary,
            opacity: 0.22 + index * 0.055,
            transform: `translateX(-50%) rotate(${index * 30}deg)`,
            transformOrigin: '1px 7px'
          }}
        />
      ))}
    </span>
  )
}

export function NdjcPullRefreshContainer({
  children,
  isRefreshing = false,
  refreshing,
  onRefresh,
  showIndicator = true,
  showHint = false
}: {
  children: React.ReactNode
  isRefreshing?: boolean
  refreshing?: boolean
  onRefresh?: () => void
  showIndicator?: boolean
  showHint?: boolean
}) {
  const [pullHintState, setPullHintState] = React.useState<'idle' | 'pull' | 'release'>('idle')
  const touchStartYRef = React.useRef<number | null>(null)
  const touchStartXRef = React.useRef<number | null>(null)
  const pullDistanceRef = React.useRef(0)
  const refreshLockedRef = React.useRef(false)
  const [pullRefreshing, setPullRefreshing] = React.useState(false)
  const activeRefreshing = Boolean(refreshing ?? isRefreshing) || pullRefreshing

  function resetPullState(): void {
    touchStartYRef.current = null
    touchStartXRef.current = null
    pullDistanceRef.current = 0
    setPullHintState('idle')
  }

  function findScrollableParent(target: EventTarget | null): HTMLElement | null {
    let node = target instanceof HTMLElement ? target : null

    while (node) {
      const overflowY = window.getComputedStyle(node).overflowY
      const canScroll = node.scrollHeight > node.clientHeight
      const isScrollable = canScroll && (overflowY === 'auto' || overflowY === 'scroll')

      if (isScrollable) {
        return node
      }

      node = node.parentElement
    }

    return null
  }

  function handleTouchStart(event: React.TouchEvent<HTMLElement>): void {
    if (activeRefreshing || refreshLockedRef.current || !onRefresh) return

    const touch = event.touches[0]
    if (!touch) return

    const scrollable = findScrollableParent(event.target)
    if (scrollable && scrollable.scrollTop > 0) {
      resetPullState()
      return
    }

    touchStartYRef.current = touch.clientY
    touchStartXRef.current = touch.clientX
    pullDistanceRef.current = 0
    setPullHintState('idle')
  }

  function handleTouchMove(event: React.TouchEvent<HTMLElement>): void {
    if (activeRefreshing || refreshLockedRef.current || !onRefresh) return
    if (touchStartYRef.current == null || touchStartXRef.current == null) return

    const touch = event.touches[0]
    if (!touch) return

    const deltaY = touch.clientY - touchStartYRef.current
    const deltaX = Math.abs(touch.clientX - touchStartXRef.current)

    if (deltaY <= 0 || deltaX > deltaY) {
      pullDistanceRef.current = 0
      setPullHintState('idle')
      return
    }

    const scrollable = findScrollableParent(event.target)
    if (scrollable && scrollable.scrollTop > 0) {
      pullDistanceRef.current = 0
      setPullHintState('idle')
      return
    }

    pullDistanceRef.current = deltaY

    if (deltaY >= 40) {
      setPullHintState('release')
    } else if (deltaY >= 8) {
      setPullHintState('pull')
    } else {
      setPullHintState('idle')
    }
  }

  function handleTouchEnd(): void {
    if (activeRefreshing || refreshLockedRef.current || !onRefresh) {
      resetPullState()
      return
    }

    const shouldRefresh = pullDistanceRef.current >= 40

    resetPullState()

    if (!shouldRefresh) return

    refreshLockedRef.current = true

    setPullRefreshing(true)
    void (async () => {
      try {
        await onRefresh()
      } catch (error) {
        console.warn('Refresh failed', error)
      } finally {
        refreshLockedRef.current = false
        setPullRefreshing(false)
      }
    })()
  }

  function handleTouchCancel(): void {
    resetPullState()
  }

  const hintText = pullRefreshing
    ? 'Refreshing...'
    : pullHintState === 'release'
      ? 'Release to refresh'
      : pullHintState === 'pull'
        ? 'Pull to refresh'
        : ''

  return (
    <section
      className={cx('ndjc-pull-refresh-container', activeRefreshing && 'is-refreshing')}
      style={apkPullRefreshRootStyle}
      data-refreshing={activeRefreshing ? 'true' : 'false'}
      aria-busy={activeRefreshing}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {showHint ? (
        <div
          className="ndjc-pull-refresh-hint-wrap"
          style={apkPullRefreshHintStyle}
          aria-hidden="true"
          data-visible={hintText ? 'true' : 'false'}
        >
          <span
            className="ndjc-pull-refresh-hint-pill"
            style={{
              ...apkPullRefreshHintPillStyle,
              opacity: hintText ? 1 : 0,
              transform: hintText ? 'translateY(18px)' : 'translateY(-120%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: pullRefreshing ? 7 : 0
            }}
          >
            {pullRefreshing ? (
              <NdjcPullRefreshHintSpinner />
            ) : null}

            <span>
              {hintText || 'Pull to refresh'}
            </span>
          </span>
        </div>
      ) : null}

      {activeRefreshing && showIndicator ? (
        <div
          className="ndjc-pull-refresh-indicator-wrap"
          style={apkPullRefreshIndicatorWrapStyle}
          aria-hidden="true"
        >
          <NdjcSpinner
            className="ndjc-pull-refresh-indicator"
            size={APK_SHELL_UI.pullRefreshIndicatorSize}
            stroke={2}
            tone="primary"
            style={apkPullRefreshIndicatorStyle}
          />
        </div>
      ) : null}

      {children}
    </section>
  )
}

export function NdjcAdminPullRefreshContainer({
  children,
  isRefreshing = false,
  refreshing,
  onRefresh
}: {
  children: React.ReactNode
  isRefreshing?: boolean
  refreshing?: boolean
  onRefresh?: () => void
}) {
  return (
    <NdjcPullRefreshContainer
      isRefreshing={isRefreshing}
      refreshing={refreshing}
      onRefresh={onRefresh}
      showIndicator={false}
      showHint
    >
      {children}
    </NdjcPullRefreshContainer>
  )
}

export function NdjcCustomerPullRefreshContainer({
  children,
  isRefreshing = false,
  refreshing,
  onRefresh
}: {
  children: React.ReactNode
  isRefreshing?: boolean
  refreshing?: boolean
  onRefresh?: () => void
}) {
  return (
    <NdjcPullRefreshContainer
      isRefreshing={isRefreshing}
      refreshing={refreshing}
      onRefresh={onRefresh}
      showIndicator={false}
      showHint
    >
      {children}
    </NdjcPullRefreshContainer>
  )
}

export function NdjcSearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M10.8 18.1a7.3 7.3 0 1 1 0-14.6 7.3 7.3 0 0 1 0 14.6Z"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.1 16.1 21 21"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function NdjcTwoColumnGrid({ style, ...props }: React.ComponentPropsWithoutRef<'section'>) {
  return <section {...props} style={{
    width: '100%', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: APK_EDIT_ITEM_UI.fieldGap, ...style
  }} />
}

export function NdjcPageContent({ style, ...props }: React.ComponentPropsWithoutRef<'section'>) {
  return <section {...props} style={{
    width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
    alignSelf: 'center', boxSizing: 'border-box', background: 'transparent',
    boxShadow: 'none', borderRadius: 0, padding: 0, ...style
  }} />
}
