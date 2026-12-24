// A timestamp alone cannot distinguish messages sent in the same millisecond.
export function buildChatTimeCursorFilter(timeMs: number, id: string | null | undefined, direction: 'before' | 'after'): string {
  const time = Math.trunc(timeMs)
  const op = direction === 'before' ? 'lt' : 'gt'
  const cursorId = String(id || '').trim()
  if (!cursorId) return `time_ms=${op}.${time}`
  const quotedId = encodeURIComponent(JSON.stringify(cursorId))
  return `or=(time_ms.${op}.${time},and(time_ms.eq.${time},id.${op}.${quotedId}))`
}

export function compareChatTimeCursor(a: { timeMs: number; id: string }, b: { timeMs: number; id: string }): number {
  const time = Number(a.timeMs || 0) - Number(b.timeMs || 0)
  return time || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}
