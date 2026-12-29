import { ShowcaseNavigationStack, type ShowcaseNavigationEntry } from './showcaseNavigationStack'

export const SHOWCASE_HISTORY_KEY = '__ndjc_showcase_navigation__'

export type ShowcaseHistoryEntry = {
  session: string
  index: number
  screen: string
}

export interface ShowcaseHistoryAdapter {
  read(): unknown
  replace(entry: ShowcaseHistoryEntry): void
  push(entry: ShowcaseHistoryEntry): void
  go(delta: number): void
}

export function readShowcaseHistoryEntry(state: unknown): ShowcaseHistoryEntry | null {
  if (!state || typeof state !== 'object') return null
  const entry = (state as Record<string, unknown>)[SHOWCASE_HISTORY_KEY]
  if (!entry || typeof entry !== 'object') return null
  const { session, index, screen } = entry as Partial<ShowcaseHistoryEntry>
  return typeof session === 'string' && session.length > 0 &&
    Number.isSafeInteger(index) && Number(index) >= 0 && typeof screen === 'string' && screen.length > 0
    ? { session, index: Number(index), screen } : null
}

// Browser history mirrors the ordered business visits. Business back handlers
// decide whether an exit is allowed, and call back() only after accepting it.
export class ShowcaseScreenHistory<Context> {
  private stack: ShowcaseNavigationStack<Context>
  private latest: ShowcaseNavigationEntry<Context>
  private pendingIndex: number | null = null
  private handlingPop = false

  constructor(
    private readonly adapter: ShowcaseHistoryAdapter,
    private readonly session: string,
    private readonly home: ShowcaseNavigationEntry<Context>,
    initial: ShowcaseNavigationEntry<Context>
  ) {
    this.latest = initial
    this.stack = new ShowcaseNavigationStack(home, initial)
    this.adapter.replace(this.entry(0, 'Home'))
    if (this.stack.index) this.adapter.push(this.entry(this.stack.index, initial.screen))
  }

  private entry(index: number, screen: string): ShowcaseHistoryEntry {
    return { session: this.session, index, screen }
  }

  private move(from: number, to: number): void {
    if (from === to) return
    this.pendingIndex = to
    this.adapter.go(to - from)
  }

  get previous(): ShowcaseNavigationEntry<Context> | null {
    return this.stack.previous
  }

  back(): ShowcaseNavigationEntry<Context> | null {
    const from = this.stack.index
    const target = this.stack.back()
    if (!target) return null
    this.latest = target
    if (!this.handlingPop && this.pendingIndex === null) this.move(from, this.stack.index)
    return target
  }

  sync(next: ShowcaseNavigationEntry<Context>): void {
    this.latest = next
    if (this.pendingIndex !== null || this.handlingPop) return
    if (this.stack.current.key === next.key) {
      this.stack.visit(next)
      return
    }

    const from = this.stack.index
    if (next.screen === 'Home') {
      this.stack.reset(next)
      this.move(from, 0)
      return
    }
    // Authentication is a boundary. Never return to an expired merchant page.
    if (next.screen === 'Login' && from > 0) {
      this.stack.reset(this.home)
      this.move(from, 0)
      return
    }
    if (this.stack.current.screen === 'Login' && next.screen === 'Admin') {
      this.stack.replace(next)
      this.adapter.replace(this.entry(from, next.screen))
      return
    }
    this.stack.visit(next)
    this.adapter.push(this.entry(this.stack.index, next.screen))
  }

  popState(state: unknown, runBack: () => void): void {
    const entry = readShowcaseHistoryEntry(state)
    const owned = entry?.session === this.session
    if (this.pendingIndex !== null && owned && entry.index === this.pendingIndex) {
      this.pendingIndex = null
      // Another back may have been accepted while the browser was moving.
      if (entry.index !== this.stack.index) {
        this.move(entry.index, this.stack.index)
      } else {
        this.sync(this.latest)
      }
      return
    }
    this.pendingIndex = null
    const from = this.stack.index
    if (owned && entry.index === from && entry.screen === this.stack.current.screen) return
    if (owned && entry.index > from) {
      // Browser forward cannot restore an edited business context.
      this.move(entry.index, from)
      return
    }
    if (from === 0 && !owned) return

    this.handlingPop = true
    try {
      runBack()
    } finally {
      this.handlingPop = false
    }

    if (owned) {
      // A blocked exit leaves the stack unchanged. A multi-entry browser
      // traversal is brought back to the single accepted business step.
      this.move(entry.index, this.stack.index)
      return
    }

    // An unknown same-document entry cannot safely restore old business state.
    this.stack.reset(this.home)
    this.adapter.replace(this.entry(0, 'Home'))
    if (this.latest.screen !== 'Home') {
      this.stack.visit(this.latest)
      this.adapter.push(this.entry(1, this.latest.screen))
    }
  }
}
