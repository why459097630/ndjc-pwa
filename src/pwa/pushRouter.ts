export type PushRoutePayload = {
  route?: string
  [key: string]: unknown
}

export type PushRouteHandler = (payload: PushRoutePayload) => void

const handlers = new Set<PushRouteHandler>()

export function subscribePushRoute(handler: PushRouteHandler): () => void {
  handlers.add(handler)
  return () => handlers.delete(handler)
}

export function dispatchPushRoute(payload: PushRoutePayload) {
  handlers.forEach(handler => handler(payload))
}

let pushRouteListenerInstalled = false

function handlePushRouteMessage(event: MessageEvent): void {
  if (event.data?.type !== 'NDJC_PUSH_ROUTE') {
    return
  }

  const payload = event.data.payload && typeof event.data.payload === 'object'
    ? event.data.payload
    : {}

  const ready = handlers.size > 0
  dispatchPushRoute({
    ...payload,
    route: String(event.data.route || payload.route || '').trim()
  })
  if (ready && event.ports[0]) event.ports[0].postMessage('received')
}

export function installPushRouteListener(): () => void {
  if (typeof window === 'undefined') return () => {}
  if (!('serviceWorker' in navigator)) return () => {}

  if (pushRouteListenerInstalled) {
    return () => {}
  }

  pushRouteListenerInstalled = true
  navigator.serviceWorker.addEventListener('message', handlePushRouteMessage)

  return () => {
    if (!pushRouteListenerInstalled) return

    navigator.serviceWorker.removeEventListener('message', handlePushRouteMessage)
    pushRouteListenerInstalled = false
  }
}
