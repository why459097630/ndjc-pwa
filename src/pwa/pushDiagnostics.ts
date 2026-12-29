const DATABASE = 'ndjc-push-diagnostics'
const STORE = 'events'

export type PushDiagnosticEvent = {
  trace: string
  time: number
  storeId: string
  type: string
  version: string
  phase: string
  reason: string
  errorName: string
}

export function readPushDiagnosticEvents(storeId: string): Promise<PushDiagnosticEvent[] | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    let finished = false
    const finish = (value: PushDiagnosticEvent[] | null) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), 2000)
    let request: IDBOpenDBRequest
    try { request = indexedDB.open(DATABASE, 1) } catch { finish(null); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { autoIncrement: true })
      }
    }
    request.onerror = request.onblocked = () => finish(null)
    request.onsuccess = () => {
      const db = request.result
      if (finished) { db.close(); return }
      try {
        const transaction = db.transaction(STORE, 'readonly')
        const read = transaction.objectStore(STORE).getAll()
        read.onsuccess = () => {
          const events = (read.result as PushDiagnosticEvent[]).filter(event =>
            event.storeId === storeId || event.storeId === '')
          finish(events.sort((a, b) => b.time - a.time))
        }
        read.onerror = () => finish(null)
        transaction.oncomplete = transaction.onerror = transaction.onabort = () => db.close()
      } catch { db.close(); finish(null) }
    }
  })
}

function readWorkerVersion(worker: ServiceWorker | null | undefined): Promise<string> {
  if (!worker) return Promise.resolve('unavailable')
  return new Promise(resolve => {
    const channel = new MessageChannel()
    const finish = (version: string) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(version)
    }
    const timer = setTimeout(() => finish('unavailable (older worker or no response)'), 2000)
    channel.port1.onmessage = event => {
      const version = event.data?.version
      finish(typeof version === 'string' ? version : 'unavailable')
    }
    try { worker.postMessage({ type: 'NDJC_PUSH_DIAGNOSTICS_VERSION' }, [channel.port2]) }
    catch { finish('unavailable') }
  })
}

export async function formatPushDiagnostics(storeId: string): Promise<string> {
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
  const registration = supported ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined
  const [active, controller, events] = await Promise.all([
    readWorkerVersion(registration?.active),
    readWorkerVersion(supported ? navigator.serviceWorker.controller : null),
    readPushDiagnosticEvents(storeId)
  ])
  const lines = [
    'NDJC push diagnostics',
    'Active Service Worker: ' + active,
    'Page controller: ' + controller,
    'Notification permission: ' + (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission),
    'Display accepted means showNotification resolved; OS visibility is not confirmed.'
  ]
  if (events === null) lines.push('Local diagnostic storage unavailable.')
  else if (!events.length) lines.push('No local push records for this store.')
  else for (const event of events) {
    lines.push([new Date(event.time).toISOString(), event.trace, event.type, event.phase,
      event.reason, event.errorName, event.version].filter(Boolean).join(' | '))
  }
  return lines.join('\n')
}
