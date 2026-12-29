'use client'

import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { SHOWCASE_HISTORY_KEY, ShowcaseScreenHistory, type ShowcaseHistoryEntry } from './showcaseScreenHistory'
import type { ShowcaseNavigationEntry } from './showcaseNavigationStack'

function writeHistory(entry: ShowcaseHistoryEntry, replace: boolean): void {
  const current = window.history.state
  const state = {
    ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
    [SHOWCASE_HISTORY_KEY]: entry
  }
  if (replace) window.history.replaceState(state, '', window.location.href)
  else window.history.pushState(state, '', window.location.href)
}

export function useShowcaseScreenHistory<Context>(
  entry: ShowcaseNavigationEntry<Context>,
  onBack: () => boolean,
  restore: (entry: ShowcaseNavigationEntry<Context>) => void,
  setScreen: (screen: string) => void
): (fallback: string) => void {
  const current = useRef({ entry, onBack, restore, setScreen })
  const history = useRef<ShowcaseScreenHistory<Context> | null>(null)

  useLayoutEffect(() => {
    current.current = { entry, onBack, restore, setScreen }
    history.current?.sync(entry)
  })

  useLayoutEffect(() => {
    const initial = current.current.entry
    const home = { ...initial, screen: 'Home', key: 'Home' }
    const session = window.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(36).slice(2)
    const controller = history.current ?? new ShowcaseScreenHistory({
      read: () => window.history.state,
      replace: value => writeHistory(value, true),
      push: value => writeHistory(value, false),
      go: delta => window.history.go(delta)
    }, session, home, initial)
    history.current = controller
    const onPopState = (event: PopStateEvent) => {
      controller.popState(event.state, () => {
        flushSync(() => { current.current.onBack() })
      })
    }
    window.addEventListener('popstate', onPopState)
    return () => { window.removeEventListener('popstate', onPopState) }
  }, [])

  return (fallback: string) => {
    const target = history.current?.back()
    if (!target) {
      current.current.setScreen(fallback)
      return
    }
    current.current.restore(target)
    current.current.setScreen(target.screen)
  }
}
