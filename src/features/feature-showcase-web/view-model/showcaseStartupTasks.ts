// Let the first frame paint before doing nonessential startup maintenance.
export function scheduleShowcaseStartupMaintenance(task: () => void): () => void {
  let cancelled = false
  let frame = 0
  let idle: number | undefined
  let timer: number | undefined
  const run = () => { if (!cancelled) task() }
  frame = window.requestAnimationFrame(() => {
    frame = window.requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idle = window.requestIdleCallback(run, { timeout: 3000 })
      } else {
        timer = window.setTimeout(run, 1000)
      }
    })
  })
  return () => {
    cancelled = true
    window.cancelAnimationFrame(frame)
    if (idle !== undefined) window.cancelIdleCallback(idle)
    if (timer !== undefined) window.clearTimeout(timer)
  }
}

export function installShowcaseVisiblePolling(actions: {
  refresh: () => void
  start: () => void
  stop: () => void
}): () => void {
  const update = () => {
    if (document.visibilityState !== 'visible') {
      actions.stop()
      return
    }
    actions.refresh()
    actions.start()
  }
  document.addEventListener('visibilitychange', update)
  update()
  return () => {
    document.removeEventListener('visibilitychange', update)
    actions.stop()
  }
}
