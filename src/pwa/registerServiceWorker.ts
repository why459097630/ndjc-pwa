export type RegisterServiceWorkerOptions = {
  onUpdateAvailable?: (registration: ServiceWorkerRegistration) => void
}

function notifyWaitingServiceWorkerIfAvailable(
  registration: ServiceWorkerRegistration,
  options: RegisterServiceWorkerOptions
): boolean {
  if (registration.waiting && navigator.serviceWorker.controller) {
    options.onUpdateAvailable?.(registration)
    return true
  }

  return false
}

function observeServiceWorkerUpdate(
  registration: ServiceWorkerRegistration,
  options: RegisterServiceWorkerOptions
): void {
  registration.addEventListener('updatefound', () => {
    const installingWorker = registration.installing

    if (!installingWorker) return

    installingWorker.addEventListener('statechange', () => {
      if (
        installingWorker.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        options.onUpdateAvailable?.(registration)
      }
    })
  })
}

export async function registerServiceWorker(
  options: RegisterServiceWorkerOptions = {}
): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined') return null
  if (!('serviceWorker' in navigator)) return null

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      updateViaCache: 'none'
    })

    if (!registration) return null
    notifyWaitingServiceWorkerIfAvailable(registration, options)
    observeServiceWorkerUpdate(registration, options)

    return registration
  } catch (error) {
    console.warn('NDJC service worker registration failed', error)
    return null
  }
}

export async function checkServiceWorkerForUpdate(
  options: RegisterServiceWorkerOptions = {}
): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined') return null
  if (!('serviceWorker' in navigator)) return null

  try {
    const registration = await navigator.serviceWorker.getRegistration()

    if (!registration) return null

    if (notifyWaitingServiceWorkerIfAvailable(registration, options)) {
      return registration
    }

    await registration.update()
    notifyWaitingServiceWorkerIfAvailable(registration, options)

    return registration
  } catch (error) {
    console.warn('NDJC service worker update check failed', error)
    return null
  }
}

export function activateWaitingServiceWorker(registration: ServiceWorkerRegistration | null): boolean {
  if (!registration || !registration.waiting) return false

  registration.waiting.postMessage({
    type: 'NDJC_SKIP_WAITING'
  })

  return true
}