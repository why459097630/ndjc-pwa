'use client'

import React from 'react'
import { NdjcPillBadge } from './showcaseControls'
import { bookingEmployeeStyle } from './showcaseBookingStatusStyles'

export function BookingEmployeeBadge({ name }: { name: string }) {
  const viewportRef = React.useRef<HTMLSpanElement>(null)
  const textRef = React.useRef<HTMLSpanElement>(null)

  React.useEffect(() => {
    const viewport = viewportRef.current
    const text = textRef.current
    if (!viewport || !text) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = true
    let animation: Animation | undefined
    let distance = 0

    const update = () => {
      const nextDistance = Math.max(0, text.scrollWidth - viewport.clientWidth)
      const shouldPlay = nextDistance > 1 && visible && !document.hidden && !reducedMotion.matches
      if (shouldPlay && animation && distance === nextDistance) return
      animation?.cancel()
      animation = undefined
      distance = nextDistance
      if (!shouldPlay || !text.animate) return

      const travel = Math.max(1000, distance * 35)
      const startPause = 1500
      const endPause = 1000
      const duration = startPause + travel * 2 + endPause
      animation = text.animate([
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: startPause / duration },
        { transform: `translateX(-${distance}px)`, offset: (startPause + travel) / duration },
        { transform: `translateX(-${distance}px)`, offset: (startPause + travel + endPause) / duration },
        { transform: 'translateX(0)', offset: 1 }
      ], { duration, iterations: 2, easing: 'linear' })
    }

    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined
    resize?.observe(viewport)
    resize?.observe(text)
    const intersection = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting ?? true
      update()
    }) : undefined
    intersection?.observe(viewport)
    reducedMotion.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('resize', update)
    update()

    return () => {
      animation?.cancel()
      resize?.disconnect()
      intersection?.disconnect()
      reducedMotion.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('resize', update)
    }
  }, [name])

  return (
    <NdjcPillBadge style={{ ...bookingEmployeeStyle, border: '1px solid transparent',
      flex: '0 1 auto', minWidth: 0, maxWidth: 'min(100%, 180px)' }}>
      <span ref={viewportRef} title={name} style={{ display: 'block', minWidth: 0, overflow: 'hidden',
        whiteSpace: 'nowrap' }}>
        <span ref={textRef} style={{ display: 'inline-block', width: 'max-content' }}>{name}</span>
      </span>
    </NdjcPillBadge>
  )
}
