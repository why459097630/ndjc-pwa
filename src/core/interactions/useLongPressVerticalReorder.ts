'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Gesture = {
  key: string
  inputId: number
  kind: 'touch' | 'pointer'
  startX: number
  startY: number
  y: number
  grabOffset: number
  timer: ReturnType<typeof setTimeout> | null
  dragging: boolean
  original: string[]
}

type Row = { key: string; element: HTMLElement; top: number; height: number }
type Layout = {
  rows: Row[]
  top: number
  scroller: HTMLElement | null
  scrollTop: number
  scrollBounds: { top: number; bottom: number } | null
}

const HOLD_MS = 450
const MOVE_SLOP = 8
const OFFSET_PROPERTY = '--ndjc-reorder-offset-y'

function readRows(container: HTMLElement): Row[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-reorder-key]'), element => ({
    key: element.dataset.reorderKey!,
    element,
    top: element.offsetTop,
    height: element.offsetHeight
  }))
}

function findScroller(container: HTMLElement): HTMLElement | null {
  let element = container.parentElement
  while (element && element !== document.body) {
    if (/(auto|scroll)/.test(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight) return element
    element = element.parentElement
  }
  const root = document.scrollingElement as HTMLElement | null
  return root && root.scrollHeight > root.clientHeight ? root : null
}

function scrollBounds(scroller: HTMLElement | null) {
  if (!scroller) return null
  if (scroller === document.scrollingElement) return { top: 0, bottom: window.innerHeight }
  const { top, bottom } = scroller.getBoundingClientRect()
  return { top, bottom }
}

export function useLongPressVerticalReorder({
  items, disabled, onDragStart, onReorder
}: {
  items: readonly string[]
  disabled: boolean
  onDragStart?: (key: string) => void
  onReorder: (order: string[]) => Promise<boolean>
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const latest = useRef({ items, disabled, onDragStart, onReorder })
  latest.current = { items, disabled, onDragStart, onReorder }
  const gesture = useRef<Gesture | null>(null)
  const layout = useRef<Layout | null>(null)
  const visualBefore = useRef<Map<string, number> | null>(null)
  const animations = useRef(new Map<string, Animation>())
  const previewRef = useRef<string[] | null>(null)
  const committingRef = useRef(false)
  const [preview, setPreview] = useState<string[] | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [committing, setCommitting] = useState(false)

  // Only reorder commits need a layout read. Pointer movement updates a CSS
  // property on the dragged row without rendering the React screen.
  useLayoutEffect(() => {
    const container = containerRef.current
    const g = gesture.current
    const current = layout.current
    if (!container || !g?.dragging || !current) return

    if (visualBefore.current) {
      const before = visualBefore.current
      visualBefore.current = null
      current.rows = readRows(container)
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      for (const row of current.rows) {
        if (row.key === g.key) continue
        animations.current.get(row.key)?.cancel()
        animations.current.delete(row.key)
        const previousTop = before.get(row.key)
        const delta = previousTop === undefined ? 0 : previousTop - (current.top + row.top)
        if (!reducedMotion && Math.abs(delta) > 0.5 && typeof row.element.animate === 'function') {
          const animation = row.element.animate(
            [{ transform: `translate3d(0, ${delta}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
            { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
          )
          animations.current.set(row.key, animation)
          animation.onfinish = () => {
            if (animations.current.get(row.key) === animation) animations.current.delete(row.key)
          }
        }
      }
    }
    const row = current.rows.find(item => item.key === g.key)
    row?.element.style.setProperty(OFFSET_PROPERTY, `${g.y - g.grabOffset - current.top - row.top}px`)
  }, [preview, activeKey])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let frame = 0
    let suppressClickUntil = 0
    let suppressedKey: string | null = null
    let mounted = true

    function rowFor(target: EventTarget | null): HTMLElement | null {
      const row = target instanceof Element ? target.closest<HTMLElement>('[data-reorder-key]') : null
      return row && container!.contains(row) ? row : null
    }

    function clearTimer(g: Gesture) {
      if (g.timer !== null) clearTimeout(g.timer)
      g.timer = null
    }

    function setOrder(order: string[] | null) {
      previewRef.current = order
      if (mounted) setPreview(order)
    }

    function cancelAnimations() {
      for (const animation of animations.current.values()) animation.cancel()
      animations.current.clear()
    }

    function placeDraggedRow() {
      const g = gesture.current
      const current = layout.current
      if (!g?.dragging || !current) return
      const row = current.rows.find(item => item.key === g.key)
      row?.element.style.setProperty(OFFSET_PROPERTY, `${g.y - g.grabOffset - current.top - row.top}px`)
    }

    function updateTarget() {
      const g = gesture.current
      const current = layout.current
      const order = previewRef.current
      if (!g?.dragging || !current || !order) return
      placeDraggedRow()
      // Wait for the previous React reorder to commit before measuring again.
      if (visualBefore.current) return
      const others = current.rows.filter(row => row.key !== g.key)
      const target = others.filter(row => g.y > current.top + row.top + row.height / 2).length
      const index = order.indexOf(g.key)
      if (index < 0 || index === target) return
      const before = new Map<string, number>()
      for (const row of others) before.set(row.key, row.element.getBoundingClientRect().top)
      visualBefore.current = before
      const next = order.filter(key => key !== g.key)
      next.splice(target, 0, g.key)
      setOrder(next)
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(() => processFrame(true))
    }

    function processFrame(allowScroll: boolean) {
      frame = 0
      const g = gesture.current
      const current = layout.current
      if (!g?.dragging || !current) return
      let scrolling = false
      const bounds = current.scrollBounds
      if (allowScroll && bounds && current.scroller) {
        const edge = 48
        const delta = g.y < bounds.top + edge
          ? -Math.min(12, (bounds.top + edge - g.y) / 4)
          : g.y > bounds.bottom - edge
            ? Math.min(12, (g.y - bounds.bottom + edge) / 4) : 0
        if (delta) {
          const previous = current.scroller.scrollTop
          current.scroller.scrollTop += delta
          const next = current.scroller.scrollTop
          if (next !== previous) {
            current.top -= next - current.scrollTop
            current.scrollTop = next
            scrolling = true
          }
        }
      }
      updateTarget()
      if (scrolling) schedule()
    }

    function beginDrag(g: Gesture) {
      if (gesture.current !== g || latest.current.disabled || committingRef.current) return
      const scroller = findScroller(container!)
      cancelAnimations()
      layout.current = {
        rows: readRows(container!),
        top: container!.getBoundingClientRect().top,
        scroller,
        scrollTop: scroller?.scrollTop ?? 0,
        scrollBounds: scrollBounds(scroller)
      }
      g.timer = null
      g.dragging = true
      suppressedKey = g.key
      suppressClickUntil = Infinity
      previewRef.current = [...g.original]
      setActiveKey(g.key)
      latest.current.onDragStart?.(g.key)
      placeDraggedRow()
      schedule()
    }

    function start(target: EventTarget | null, x: number, y: number, inputId: number, kind: Gesture['kind']) {
      if (gesture.current || latest.current.disabled || committingRef.current) return
      const row = rowFor(target)
      const key = row?.dataset.reorderKey
      if (!row || key === undefined || !latest.current.items.includes(key)) return
      const g: Gesture = {
        key, inputId, kind, startX: x, startY: y, y,
        grabOffset: y - row.getBoundingClientRect().top,
        timer: null, dragging: false, original: [...latest.current.items]
      }
      suppressedKey = null
      gesture.current = g
      g.timer = setTimeout(() => beginDrag(g), HOLD_MS)
    }

    function move(x: number, y: number) {
      const g = gesture.current
      if (!g) return
      if (!g.dragging) {
        if (Math.hypot(x - g.startX, y - g.startY) > MOVE_SLOP) {
          clearTimer(g)
          gesture.current = null
        }
        return
      }
      g.y = y
      schedule()
    }

    async function commit(order: string[], focusKey?: string) {
      if (committingRef.current) return
      committingRef.current = true
      setCommitting(true)
      setOrder(order)
      try {
        await latest.current.onReorder(order)
      } finally {
        committingRef.current = false
        if (mounted) setCommitting(false)
        setOrder(null)
        if (focusKey) requestAnimationFrame(() => {
          if (!mounted || document.activeElement !== document.body) return
          const row = Array.from(container!.querySelectorAll<HTMLElement>('[data-reorder-key]'))
            .find(element => element.dataset.reorderKey === focusKey)
          row?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
        })
      }
    }

    function finish(cancel: boolean, finalY?: number) {
      const g = gesture.current
      if (!g) return
      clearTimer(g)
      if (g.dragging && !cancel) {
        if (finalY !== undefined) g.y = finalY
        cancelAnimationFrame(frame)
        processFrame(false)
      }
      gesture.current = null
      cancelAnimationFrame(frame)
      frame = 0
      if (!g.dragging) return
      suppressedKey = g.key
      suppressClickUntil = Date.now() + 700
      layout.current?.rows.find(row => row.key === g.key)?.element.style.removeProperty(OFFSET_PROPERTY)
      layout.current = null
      visualBefore.current = null
      setActiveKey(null)
      const order = previewRef.current
      const unchangedSource = g.original.length === latest.current.items.length &&
        g.original.every((key, index) => key === latest.current.items[index])
      if (!cancel && !latest.current.disabled && unchangedSource && order && order.some((key, index) => key !== g.original[index])) {
        void commit(order).catch(() => {})
      } else {
        cancelAnimations()
        setOrder(null)
      }
    }

    function pointerDown(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.button !== 0) return
      suppressedKey = null
      start(event.target, event.clientX, event.clientY, event.pointerId, 'pointer')
    }
    function pointerMove(event: PointerEvent) {
      const g = gesture.current
      if (g?.kind !== 'pointer' || g.inputId !== event.pointerId) return
      if (g.dragging) event.preventDefault()
      move(event.clientX, event.clientY)
    }
    function pointerUp(event: PointerEvent) {
      const g = gesture.current
      if (g?.kind === 'pointer' && g.inputId === event.pointerId) finish(event.type === 'pointercancel', event.clientY)
    }
    function touchStart(event: TouchEvent) {
      suppressedKey = null
      if (event.touches.length !== 1) { finish(true); return }
      const touch = event.changedTouches[0]
      if (touch) start(event.target, touch.clientX, touch.clientY, touch.identifier, 'touch')
    }
    function touchMove(event: TouchEvent) {
      const g = gesture.current
      if (g?.kind !== 'touch') return
      const touch = Array.from(event.touches).find(item => item.identifier === g.inputId)
      if (!touch) return
      if (g.dragging) {
        if (event.cancelable) event.preventDefault()
        event.stopPropagation()
      }
      move(touch.clientX, touch.clientY)
    }
    function touchEnd(event: TouchEvent) {
      const g = gesture.current
      if (g?.kind !== 'touch') return
      const touch = Array.from(event.changedTouches).find(item => item.identifier === g.inputId)
      if (touch) {
        if (g.dragging) event.stopPropagation()
        finish(event.type === 'touchcancel', touch.clientY)
      }
    }
    function onScroll(event: Event) {
      const current = layout.current
      if (!current || !gesture.current?.dragging) return
      const scroller = current.scroller
      if (scroller && (event.target === scroller ||
        (scroller === document.scrollingElement && event.target === document))) {
        const next = scroller.scrollTop
        current.top -= next - current.scrollTop
        current.scrollTop = next
      } else {
        current.top = container!.getBoundingClientRect().top
        current.scrollBounds = scrollBounds(scroller)
        current.scrollTop = scroller?.scrollTop ?? 0
      }
      schedule()
    }
    function clickCapture(event: MouseEvent) {
      if (suppressedKey && Date.now() < suppressClickUntil && rowFor(event.target)?.dataset.reorderKey === suppressedKey) {
        event.preventDefault()
        event.stopPropagation()
        suppressedKey = null
      }
    }
    function contextMenu(event: Event) {
      if (rowFor(event.target)) event.preventDefault()
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && gesture.current) { finish(true); return }
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key) ||
        latest.current.disabled || committingRef.current || gesture.current) return
      const key = rowFor(event.target)?.dataset.reorderKey
      if (key === undefined) return
      const order = [...latest.current.items]
      const index = order.indexOf(key)
      const target = index + (event.key === 'ArrowUp' ? -1 : 1)
      if (index < 0 || target < 0 || target >= order.length) return
      event.preventDefault()
      latest.current.onDragStart?.(key)
      ;[order[index], order[target]] = [order[target], order[index]]
      void commit(order, key).catch(() => {})
    }
    function cancelOnResize() { finish(true) }

    container.addEventListener('pointerdown', pointerDown)
    window.addEventListener('pointermove', pointerMove, { passive: false })
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', pointerUp)
    container.addEventListener('touchstart', touchStart, { passive: true })
    document.addEventListener('touchmove', touchMove, { passive: false })
    document.addEventListener('touchend', touchEnd)
    document.addEventListener('touchcancel', touchEnd)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', cancelOnResize)
    container.addEventListener('click', clickCapture, true)
    container.addEventListener('contextmenu', contextMenu)
    container.addEventListener('keydown', keyDown)
    return () => {
      mounted = false
      const g = gesture.current
      if (g) clearTimer(g)
      layout.current?.rows.find(row => row.key === g?.key)?.element.style.removeProperty(OFFSET_PROPERTY)
      gesture.current = null
      layout.current = null
      visualBefore.current = null
      cancelAnimationFrame(frame)
      cancelAnimations()
      container.removeEventListener('pointerdown', pointerDown)
      window.removeEventListener('pointermove', pointerMove)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('pointercancel', pointerUp)
      container.removeEventListener('touchstart', touchStart)
      document.removeEventListener('touchmove', touchMove)
      document.removeEventListener('touchend', touchEnd)
      document.removeEventListener('touchcancel', touchEnd)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', cancelOnResize)
      container.removeEventListener('click', clickCapture, true)
      container.removeEventListener('contextmenu', contextMenu)
      container.removeEventListener('keydown', keyDown)
    }
  }, [])

  return { containerRef, items: preview ?? items, activeKey, busy: committing }
}
