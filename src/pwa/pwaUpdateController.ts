import {
  activateWaitingServiceWorker,
  checkServiceWorkerForUpdate,
  registerServiceWorker
} from './registerServiceWorker'
import { recordShowcaseBootEvent } from './showcaseBootDiagnostics'

type PwaUpdateControllerState = {
  updateAvailable: boolean
  refreshing: boolean
  dismissed: boolean
}

export type PwaUpdateController = {
  getSnapshot: () => PwaUpdateControllerState
  subscribe: (listener: (state: PwaUpdateControllerState) => void) => () => void
  onAppStart: () => void
  onForeground: () => void
  activate: () => void
  dismiss: () => void
  dispose: () => void
}

const NDJC_PWA_UPDATE_ACTIVATED_AT_KEY = 'ndjc:pwa-update-activated-at'
const NDJC_PWA_UPDATE_ACTIVATION_COOLDOWN_MS = 30 * 1000
const NDJC_PWA_UPDATE_CHECK_INTERVAL_MS = 60 * 1000
const NDJC_PWA_UPDATE_RELOAD_FALLBACK_MS = 1200

function markPwaUpdateActivationRequested(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(NDJC_PWA_UPDATE_ACTIVATED_AT_KEY, String(Date.now()))
  } catch {
  }
}

function clearPwaUpdateActivationRequested(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.removeItem(NDJC_PWA_UPDATE_ACTIVATED_AT_KEY)
  } catch {
  }
}

function isPwaUpdateActivationCooldownActive(): boolean {
  if (typeof window === 'undefined') return false

  try {
    const activatedAt = Number(window.sessionStorage.getItem(NDJC_PWA_UPDATE_ACTIVATED_AT_KEY) || '0')

    if (!Number.isFinite(activatedAt) || activatedAt <= 0) {
      return false
    }

    const elapsedMs = Date.now() - activatedAt

    if (elapsedMs < 0) {
      window.sessionStorage.removeItem(NDJC_PWA_UPDATE_ACTIVATED_AT_KEY)
      return false
    }

    if (elapsedMs <= NDJC_PWA_UPDATE_ACTIVATION_COOLDOWN_MS) {
      return true
    }

    window.sessionStorage.removeItem(NDJC_PWA_UPDATE_ACTIVATED_AT_KEY)
    return false
  } catch {
    return false
  }
}

export function createPwaUpdateController(): PwaUpdateController {
  let state: PwaUpdateControllerState = {
    updateAvailable: false,
    refreshing: false,
    dismissed: false
  }
  const listeners = new Set<(nextState: PwaUpdateControllerState) => void>()
  let registration: ServiceWorkerRegistration | null = null
  let started = false
  let disposed = false
  let generation = 0
  let updateCheckToken = 0
  let updateCheckInFlight = false
  let lastUpdateCheckAt = 0
  let reloadTimer: number | null = null
  let reloadStarted = false
  let activationRequested = false
  let controllerChangeListening = false

  function publish(nextState: PwaUpdateControllerState): void {
    if (disposed) return

    state = nextState
    listeners.forEach(listener => {
      listener(state)
    })
  }

  function reloadForPwaUpdate(): void {
    if (disposed || reloadStarted || typeof window === 'undefined') return

    reloadStarted = true
    recordShowcaseBootEvent('app-update-reload')
    window.location.reload()
  }

  function handleControllerChange(): void {
    // First control and updates activated by another tab must not discard this tab's drafts.
    if (!activationRequested) return
    activationRequested = false
    if (typeof window !== 'undefined' && reloadTimer !== null) {
      window.clearTimeout(reloadTimer)
      reloadTimer = null
    }

    reloadForPwaUpdate()
  }

  function handlePwaUpdateAvailable(
    nextRegistration: ServiceWorkerRegistration,
    expectedGeneration: number
  ): void {
    if (disposed || generation !== expectedGeneration) return

    registration = nextRegistration
    publish({
      updateAvailable: true,
      refreshing: false,
      dismissed: isPwaUpdateActivationCooldownActive()
    })
  }

  function checkForPwaUpdateNow(force = false, expectedGeneration = generation): void {
    if (disposed || generation !== expectedGeneration || typeof window === 'undefined') return
    if (!('serviceWorker' in navigator)) return
    if (updateCheckInFlight) return

    const now = Date.now()

    if (!force && now - lastUpdateCheckAt < NDJC_PWA_UPDATE_CHECK_INTERVAL_MS) {
      return
    }

    updateCheckInFlight = true
    const activeCheckToken = ++updateCheckToken
    lastUpdateCheckAt = now

    void checkServiceWorkerForUpdate({
      onUpdateAvailable: nextRegistration => {
        handlePwaUpdateAvailable(nextRegistration, expectedGeneration)
      }
    }).finally(() => {
      if (updateCheckToken === activeCheckToken) {
        updateCheckInFlight = false
      }
    })
  }

  function onAppStart(): void {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
    if (disposed) disposed = false

    if (!controllerChangeListening) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange)
      controllerChangeListening = true
    }

    if (started) return

    started = true
    const activeGeneration = generation

    void registerServiceWorker({
      onUpdateAvailable: nextRegistration => {
        handlePwaUpdateAvailable(nextRegistration, activeGeneration)
      }
    }).finally(() => {
      checkForPwaUpdateNow(true, activeGeneration)
    })
  }

  function onForeground(): void {
    checkForPwaUpdateNow(false)
  }

  function activate(): void {
    if (disposed || !state.updateAvailable || state.refreshing) return

    activationRequested = true
    markPwaUpdateActivationRequested()
    publish({
      ...state,
      refreshing: true,
      dismissed: true
    })

    if (typeof window === 'undefined') return

    if (reloadTimer !== null) {
      window.clearTimeout(reloadTimer)
      reloadTimer = null
    }

    let didRequestActivation = false

    try {
      didRequestActivation = activateWaitingServiceWorker(registration)
    } catch (error) {
      console.warn('NDJC service worker activation request failed', error)
      activationRequested = false
      clearPwaUpdateActivationRequested()
      publish({
        ...state,
        refreshing: false,
        dismissed: false
      })
      return
    }

    if (!didRequestActivation) {
      reloadForPwaUpdate()
      return
    }

    reloadTimer = window.setTimeout(() => {
      reloadTimer = null
      reloadForPwaUpdate()
    }, NDJC_PWA_UPDATE_RELOAD_FALLBACK_MS)
  }

  function dismiss(): void {
    if (disposed) return

    publish({
      ...state,
      dismissed: true
    })
  }

  function dispose(): void {
    if (disposed) return

    disposed = true
    started = false
    generation += 1
    updateCheckToken += 1
    updateCheckInFlight = false

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && controllerChangeListening) {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange)
      controllerChangeListening = false
    }

    if (typeof window !== 'undefined' && reloadTimer !== null) {
      window.clearTimeout(reloadTimer)
      reloadTimer = null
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
    onAppStart,
    onForeground,
    activate,
    dismiss,
    dispose
  }
}
