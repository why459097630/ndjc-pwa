'use client'

import React from 'react'
import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'

export const NDJC_WORKSPACE_MOTION = {
  collapseThreshold: 24,
  expandThreshold: 8,
  duration: 220,
  fadeDuration: 160,
  easing: 'cubic-bezier(0.2, 0, 0, 1)'
} as const

export function getNextWorkspaceCollapsed(collapsed: boolean, scrollTop: number) {
  const top = Math.max(0, scrollTop)
  return collapsed
    ? top > NDJC_WORKSPACE_MOTION.expandThreshold
    : top >= NDJC_WORKSPACE_MOTION.collapseThreshold
}

export function NdjcCollapsibleWorkspaceHeader({
  className,
  height,
  bottomPadding,
  collapsed,
  contentRef,
  animate = true,
  children
}: {
  className: string
  height: number
  bottomPadding: number
  collapsed: boolean
  contentRef: React.RefObject<HTMLElement | null>
  animate?: boolean
  children: React.ReactNode
}) {
  const previous = React.useRef<{ collapsed: boolean; positions: Map<Element, number> } | null>(null)
  const animations = React.useRef(new Map<Element, Animation>())

  React.useLayoutEffect(() => {
    const root = contentRef.current
    if (!root) return
    const last = previous.current
    const changed = last !== null && last.collapsed !== collapsed
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const offsets = new Map<Element, number>()

    for (const child of Array.from(root.children)) {
      const running = animations.current.get(child)
      let offset = 0
      if (running) {
        const transform = window.getComputedStyle(child).transform
        if (transform !== 'none') offset = new DOMMatrixReadOnly(transform).m42
        if (changed || !animate || reduceMotion) {
          running.cancel()
          animations.current.delete(child)
        }
      }
      const top = child.getBoundingClientRect().top - root.getBoundingClientRect().top
      const targetTop = top - (animations.current.has(child) ? offset : 0)
      offsets.set(child, targetTop)
      const oldTop = last?.positions.get(child)
      if (!changed || !animate || reduceMotion || oldTop === undefined || !('animate' in child)) continue
      const delta = oldTop + offset - targetTop
      if (Math.abs(delta) < 1) continue
      const animation = child.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
        { duration: NDJC_WORKSPACE_MOTION.duration, easing: NDJC_WORKSPACE_MOTION.easing }
      )
      animations.current.set(child, animation)
      animation.onfinish = () => {
        if (animations.current.get(child) === animation) animations.current.delete(child)
      }
    }
    previous.current = { collapsed, positions: offsets }
  })

  React.useEffect(() => {
    const active = animations.current
    return () => {
      active.forEach(animation => animation.cancel())
      active.clear()
    }
  }, [])

  return (
    <section
      className={`${className} ndjc-workspace-header`}
      style={{
        position: 'absolute', zIndex: 3, top: 0, left: 0, right: 0, width: '100%',
        '--ndjc-workspace-duration': `${NDJC_WORKSPACE_MOTION.duration}ms`,
        '--ndjc-workspace-fade-duration': `${NDJC_WORKSPACE_MOTION.fadeDuration}ms`,
        '--ndjc-workspace-easing': NDJC_WORKSPACE_MOTION.easing,
        height, boxSizing: 'border-box', background: NDJC_UI_COLORS.pageBackground,
        borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
        boxShadow: collapsed ? '0 8px 20px rgba(15, 23, 42, 0.04)' : 'none',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${bottomPadding}px`,
        overflow: 'hidden',
        transition: animate
          ? `height ${NDJC_WORKSPACE_MOTION.duration}ms ${NDJC_WORKSPACE_MOTION.easing}, padding-bottom ${NDJC_WORKSPACE_MOTION.duration}ms ${NDJC_WORKSPACE_MOTION.easing}`
          : 'none'
      } as React.CSSProperties}
    >
      {children}
    </section>
  )
}

export type NdjcCollapsibleAdminHeaderOptions = {
  topPadding?: number
  headerBottomPadding?: number
  collapsedHeaderBottomPadding?: number
  listGap?: number
  measureKey?: string
}

export type NdjcCollapsibleAdminHeaderState = {
  collapsed: boolean
  headerRef: React.MutableRefObject<HTMLElement | null>
  headerHeight: number
  headerContentHeight: number
  headerBottomPadding: number
  headerTotalHeight: number
  listTopPadding: number
  handleCollapseScroll: (event: React.UIEvent<HTMLElement>) => void
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>
}

export function useNdjcCollapsibleAdminHeader({
  topPadding = NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop,
  headerBottomPadding = NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlsToList,
  collapsedHeaderBottomPadding = NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.collapsedToList,
  listGap = NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.expandedListGap,
  measureKey = ''
}: NdjcCollapsibleAdminHeaderOptions = {}): NdjcCollapsibleAdminHeaderState {
  const [collapsed, setCollapsed] = React.useState(false)
  const headerRef = React.useRef<HTMLElement | null>(null)
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = React.useState(0)
  const observedHeader = React.useRef<HTMLElement | null>(null)
  const headerObserver = React.useRef<ResizeObserver | null>(null)
  const lastMeasureInputs = React.useRef<{ collapsed: boolean; measureKey: string } | null>(null)

  // The header can unmount while this hook remains mounted (for example, in booking details).
  // Check the committed element on every render so a replacement gets its own observer.
  React.useLayoutEffect(() => {
    const target = headerRef.current
    const targetChanged = observedHeader.current !== target
    if (targetChanged) {
      headerObserver.current?.disconnect()
      headerObserver.current = null
      observedHeader.current = target
    }
    const inputsChanged = !lastMeasureInputs.current ||
      lastMeasureInputs.current.collapsed !== collapsed || lastMeasureInputs.current.measureKey !== measureKey
    lastMeasureInputs.current = { collapsed, measureKey }
    if (!target) return

    const updateHeight = () => {
      if (headerRef.current !== target || !target.isConnected) return
      const height = target.getBoundingClientRect().height
      setMeasuredHeaderHeight(previous => Math.abs(previous - height) < 0.5 ? previous : height)
    }
    if (targetChanged || inputsChanged) updateHeight()
    if (targetChanged && typeof ResizeObserver !== 'undefined') {
      headerObserver.current = new ResizeObserver(updateHeight)
      headerObserver.current.observe(target)
    }
  })

  React.useLayoutEffect(() => () => {
    headerObserver.current?.disconnect()
    headerObserver.current = null
    observedHeader.current = null
    lastMeasureInputs.current = null
  }, [])

  const handleCollapseScroll = React.useCallback((event: React.UIEvent<HTMLElement>) => {
    const top = event.currentTarget.scrollTop
    setCollapsed(previous => getNextWorkspaceCollapsed(previous, top))
  }, [])

  const bottom = collapsed ? collapsedHeaderBottomPadding ?? headerBottomPadding : headerBottomPadding
  // The header uses border-box sizing. Include its divider in the total height.
  const height = topPadding + measuredHeaderHeight + bottom + 1
  return {
    collapsed, headerRef, headerHeight: measuredHeaderHeight, headerContentHeight: measuredHeaderHeight,
    headerBottomPadding: bottom, headerTotalHeight: height, listTopPadding: height + (collapsed ? 0 : listGap),
    handleCollapseScroll, setCollapsed
  }
}
