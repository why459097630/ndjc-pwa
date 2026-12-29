'use client'

import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import type { ShowcaseScreenName } from './showcaseUiContract'
import {
  SHOWCASE_HISTORY_KEY, ShowcaseScreenHistory, type ShowcaseHistoryEntry
} from './showcaseScreenHistory'

function writeHistory(entry: ShowcaseHistoryEntry, replace: boolean): void {
  const current = window.history.state
  const state = {
    ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
    [SHOWCASE_HISTORY_KEY]: entry
  }
  if (replace) window.history.replaceState(state, '', window.location.href)
  else window.history.pushState(state, '', window.location.href)
}

export function useShowcaseScreenHistory(
  screen: ShowcaseScreenName,
  onBack: () => boolean,
  forwardNavigationRef: { current: string | null }
): void {
  const current = useRef({ screen, onBack })
  const history = useRef<ShowcaseScreenHistory | null>(null)

  useLayoutEffect(() => {
    current.current = { screen, onBack }
  }, [screen, onBack])

  useLayoutEffect(() => {
    const session = window.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(36).slice(2)
    const controller = history.current ?? new ShowcaseScreenHistory({
      read: () => window.history.state,
      replace: entry => writeHistory(entry, true),
      push: entry => writeHistory(entry, false),
      go: delta => window.history.go(delta)
    }, session, current.current.screen)
    history.current = controller

    const onPopState = (event: PopStateEvent) => {
      controller.popState(event.state, () => {
        flushSync(() => { current.current.onBack() })
      })
    }
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
    }
  }, [])

  useLayoutEffect(() => {
    const forward = forwardNavigationRef.current === screen
    forwardNavigationRef.current = null
    history.current?.screenChanged(screen, forward)
  }, [screen, forwardNavigationRef])
}
