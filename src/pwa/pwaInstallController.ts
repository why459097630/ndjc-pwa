import type { PwaInstallSnapshot, PwaInstallState } from '@/contracts/pwa'

type NdjcBeforeInstallPromptChoice = {
  outcome: 'accepted' | 'dismissed'
  platform: string
}

type NdjcBeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<NdjcBeforeInstallPromptChoice>
}

type PwaInstallEventListeners = {
  beforeInstallPrompt: EventListener
  appInstalled: EventListener
  focus: EventListener
  visibilityChange: EventListener
}

export type PwaInstallController = {
  getSnapshot: () => PwaInstallSnapshot
  subscribe: (listener: (state: PwaInstallSnapshot) => void) => () => void
  start: () => void
  onForeground: () => void
  promptInstall: () => void
  dispose: () => void
}

const NDJC_PWA_LAST_STANDALONE_SEEN_AT_KEY = 'ndjc:pwa-last-standalone-seen-at'
const NDJC_PWA_LAST_PROMPT_SEEN_AT_KEY = 'ndjc:pwa-last-prompt-seen-at'

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false

  const navigatorWithStandalone = window.navigator as Navigator & {
    standalone?: boolean
  }

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  )
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false

  const userAgent = window.navigator.userAgent || ''
  const platform = window.navigator.platform || ''
  const maxTouchPoints = window.navigator.maxTouchPoints || 0

  return (
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1)
  )
}

function isSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false

  const userAgent = window.navigator.userAgent || ''

  return (
    /Safari/i.test(userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent)
  )
}

function writePwaStorageValue(key: string, value: string): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(key, value)
  } catch {
  }
}

function inspectPwaInstallState(hasInstallPrompt: boolean): PwaInstallState {
  if (typeof window === 'undefined') return 'unknown'

  const now = Date.now()

  if (isRunningStandalone()) {
    writePwaStorageValue(NDJC_PWA_LAST_STANDALONE_SEEN_AT_KEY, String(now))
    return 'standalone'
  }

  if (hasInstallPrompt) {
    writePwaStorageValue(NDJC_PWA_LAST_PROMPT_SEEN_AT_KEY, String(now))
    return 'installable'
  }

  if (isIosDevice()) {
    return isSafariBrowser() ? 'ios-manual' : 'safari-required'
  }

  const userAgent = window.navigator.userAgent || ''
  const platform = window.navigator.platform || ''

  if (/Android/i.test(userAgent)) return 'android-manual'
  if (/Mac/i.test(platform) && isSafariBrowser()) return 'mac-safari-manual'
  if (/Win|Mac|Linux|CrOS/i.test(platform) || /Windows|Macintosh|Linux|CrOS/i.test(userAgent)) {
    return 'desktop-manual'
  }

  return 'browser'
}

export function createPwaInstallController(): PwaInstallController {
  let state: PwaInstallSnapshot = {
    installState: 'unknown',
    installBusy: false
  }
  const listeners = new Set<(nextState: PwaInstallSnapshot) => void>()
  let installPromptEvent: NdjcBeforeInstallPromptEvent | null = null
  let started = false
  let disposed = false
  let generation = 0
  let promptAttemptId = 0
  let eventListeners: PwaInstallEventListeners | null = null

  function publish(nextState: PwaInstallSnapshot): void {
    if (disposed) return

    state = nextState
    listeners.forEach(listener => {
      listener(state)
    })
  }

  function refreshPwaInstallState(): void {
    if (disposed) return

    publish({
      ...state,
      installState: inspectPwaInstallState(Boolean(installPromptEvent))
    })
  }

  function start(): void {
    if (typeof window === 'undefined' || started) return

    disposed = false
    started = true
    generation += 1
    const activeGeneration = generation
    const isActive = () => !disposed && started && generation === activeGeneration

    const handleBeforeInstallPrompt: EventListener = event => {
      if (!isActive()) return

      event.preventDefault()
      installPromptEvent = event as NdjcBeforeInstallPromptEvent
      publish({
        ...state,
        installState: inspectPwaInstallState(true)
      })
    }

    const handleAppInstalled: EventListener = () => {
      if (!isActive()) return

      promptAttemptId += 1
      installPromptEvent = null
      publish({
        installState: inspectPwaInstallState(false),
        installBusy: false
      })
    }

    const handleFocus: EventListener = () => {
      if (!isActive()) return

      refreshPwaInstallState()
    }

    const handleVisibilityChange: EventListener = () => {
      if (!isActive() || document.visibilityState !== 'visible') return

      refreshPwaInstallState()
    }

    eventListeners = {
      beforeInstallPrompt: handleBeforeInstallPrompt,
      appInstalled: handleAppInstalled,
      focus: handleFocus,
      visibilityChange: handleVisibilityChange
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    refreshPwaInstallState()
  }

  function onForeground(): void {
    refreshPwaInstallState()
  }

  function promptInstall(): void {
    if (disposed) return

    const activePromptEvent = installPromptEvent

    if (!activePromptEvent) {
      refreshPwaInstallState()
      return
    }

    if (state.installBusy) return

    const activeAttemptId = ++promptAttemptId

    publish({
      ...state,
      installBusy: true
    })

    void (async () => {
      try {
        // Browser install events can only be used once, even if prompting fails.
        if (installPromptEvent === activePromptEvent) installPromptEvent = null
        await activePromptEvent.prompt()
        await activePromptEvent.userChoice

        if (disposed || promptAttemptId !== activeAttemptId) return

        if (installPromptEvent === activePromptEvent) {
          installPromptEvent = null
        }

        publish({
          installState: inspectPwaInstallState(Boolean(installPromptEvent)),
          installBusy: false
        })
      } catch (error) {
        if (disposed || promptAttemptId !== activeAttemptId) return

        console.warn('NDJC PWA installation prompt failed', error)
        publish({
          installState: inspectPwaInstallState(Boolean(installPromptEvent)),
          installBusy: false
        })
      }
    })()
  }

  function dispose(): void {
    if (disposed) return

    disposed = true
    started = false
    generation += 1
    promptAttemptId += 1

    if (eventListeners) {
      window.removeEventListener('beforeinstallprompt', eventListeners.beforeInstallPrompt)
      window.removeEventListener('appinstalled', eventListeners.appInstalled)
      window.removeEventListener('focus', eventListeners.focus)
      document.removeEventListener('visibilitychange', eventListeners.visibilityChange)
      eventListeners = null
    }

    state = {
      ...state,
      installBusy: false
    }
  }

  return {
    getSnapshot: () => state,
    subscribe: listener => {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    start,
    onForeground,
    promptInstall,
    dispose
  }
}