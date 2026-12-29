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

const HOLD_MS = 450
const MOVE_SLOP = 8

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
  const previewRef = useRef<string[] | null>(null)
  const committingRef = useRef(false)
  const [preview, setPreview] = useState<string[] | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [offsetY, setOffsetY] = useState(0)
  const [committing, setCommitting] = useState(false)

  function updateOffset() {
    const g = gesture.current
    const container = containerRef.current
    if (!g?.dragging || !container) return
    const row = Array.from(container.querySelectorAll<HTMLElement>('[data-reorder-key]'))
      .find(element => element.dataset.reorderKey === g.key)
    if (row) {
      const naturalTop = container.getBoundingClientRect().top + row.offsetTop
      setOffsetY(g.y - g.grabOffset - naturalTop)
    }
  }

  useLayoutEffect(() => {
    updateOffset()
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

    function scrollParent(): HTMLElement | null {
      let element = container!.parentElement
      while (element) {
        if (/(auto|scroll)/.test(getComputedStyle(element).overflowY) &&
          element.scrollHeight > element.clientHeight) return element
        element = element.parentElement
      }
      return null
    }

    function updateTarget(y: number) {
      const g = gesture.current
      if (!g?.dragging) return
      g.y = y
      const order = previewRef.current
      if (!order) return
      const top = container!.getBoundingClientRect().top
      const rows = Array.from(container!.querySelectorAll<HTMLElement>('[data-reorder-key]'))
      const others = rows.filter(row => row.dataset.reorderKey !== g.key)
      const target = others.filter(row => y > top + row.offsetTop + row.offsetHeight / 2).length
      const index = order.indexOf(g.key)
      if (index !== target && index >= 0) {
        const next = order.filter(key => key !== g.key)
        next.splice(target, 0, g.key)
        setOrder(next)
      }
      const row = rows.find(element => element.dataset.reorderKey === g.key)
      if (row) setOffsetY(y - g.grabOffset - top - row.offsetTop)
    }

    function autoScroll() {
      const g = gesture.current
      if (!g?.dragging) return
      const parent = scrollParent()
      if (parent) {
        const bounds = parent.getBoundingClientRect()
        const edge = 48
        const delta = g.y < bounds.top + edge
          ? -Math.min(12, (bounds.top + edge - g.y) / 4)
          : g.y > bounds.bottom - edge
            ? Math.min(12, (g.y - bounds.bottom + edge) / 4) : 0
        if (delta) {
          const previous = parent.scrollTop
          parent.scrollTop += delta
          if (parent.scrollTop !== previous) updateTarget(g.y)
        }
      }
      frame = requestAnimationFrame(autoScroll)
    }

    function beginDrag(g: Gesture) {
      if (gesture.current !== g || latest.current.disabled || committingRef.current) return
      g.timer = null
      g.dragging = true
      suppressedKey = g.key
      suppressClickUntil = Infinity
      setOrder([...g.original])
      setActiveKey(g.key)
      latest.current.onDragStart?.(g.key)
      frame = requestAnimationFrame(autoScroll)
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
      updateTarget(y)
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

    function finish(cancel: boolean) {
      const g = gesture.current
      if (!g) return
      clearTimer(g)
      gesture.current = null
      cancelAnimationFrame(frame)
      if (!g.dragging) return
      suppressedKey = g.key
      suppressClickUntil = Date.now() + 700
      setActiveKey(null)
      setOffsetY(0)
      const order = previewRef.current
      const unchangedSource = g.original.length === latest.current.items.length &&
        g.original.every((key, index) => key === latest.current.items[index])
      if (!cancel && !latest.current.disabled && unchangedSource && order && order.some((key, index) => key !== g.original[index])) {
        void commit(order).catch(() => {})
      } else {
        setOrder(null)
      }
    }

    function pointerDown(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.button !== 0) return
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
      if (g?.kind === 'pointer' && g.inputId === event.pointerId) finish(event.type === 'pointercancel')
    }
    function touchStart(event: TouchEvent) {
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
      if (Array.from(event.changedTouches).some(touch => touch.identifier === g.inputId)) {
        if (g.dragging) event.stopPropagation()
        finish(event.type === 'touchcancel')
      }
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

    container.addEventListener('pointerdown', pointerDown)
    window.addEventListener('pointermove', pointerMove, { passive: false })
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', pointerUp)
    container.addEventListener('touchstart', touchStart, { passive: true })
    document.addEventListener('touchmove', touchMove, { passive: false })
    document.addEventListener('touchend', touchEnd)
    document.addEventListener('touchcancel', touchEnd)
    container.addEventListener('click', clickCapture, true)
    container.addEventListener('contextmenu', contextMenu)
    container.addEventListener('keydown', keyDown)
    return () => {
      mounted = false
      const g = gesture.current
      if (g) clearTimer(g)
      gesture.current = null
      cancelAnimationFrame(frame)
      container.removeEventListener('pointerdown', pointerDown)
      window.removeEventListener('pointermove', pointerMove)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('pointercancel', pointerUp)
      container.removeEventListener('touchstart', touchStart)
      document.removeEventListener('touchmove', touchMove)
      document.removeEventListener('touchend', touchEnd)
      document.removeEventListener('touchcancel', touchEnd)
      container.removeEventListener('click', clickCapture, true)
      container.removeEventListener('contextmenu', contextMenu)
      container.removeEventListener('keydown', keyDown)
    }
  }, [])

  return {
    containerRef, items: preview ?? items, activeKey, offsetY,
    busy: committing
  }
}
