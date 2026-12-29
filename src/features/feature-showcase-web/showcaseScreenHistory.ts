// Coordinates the browser's same-document entries with the Showcase screen state.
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
    ? { session, index: Number(index), screen }
    : null
}

export class ShowcaseScreenHistory {
  private entries: string[]
  private index = 0
  private screen: string
  private pendingIndex: number | null = null
  private handlingBack = false
  private forwardRequested = false

  constructor(
    private readonly adapter: ShowcaseHistoryAdapter,
    private readonly session: string,
    initialScreen: string
  ) {
    this.screen = initialScreen
    this.entries = ['Home']
    this.adapter.replace(this.entry(0, 'Home'))
    // A directly opened subpage still needs a safe in-app back destination.
    if (initialScreen !== 'Home') {
      this.entries.push(initialScreen)
      this.index = 1
      this.adapter.push(this.entry(1, initialScreen))
    }
  }

  private entry(index: number, screen = this.entries[index]): ShowcaseHistoryEntry {
    return { session: this.session, index, screen }
  }

  private previousIndex(screen: string, from: number): number {
    for (let i = from - 1; i >= 0; i--) {
      if (this.entries[i] === screen) return i
    }
    return -1
  }

  private moveTo(index: number): void {
    if (index === this.index) return
    this.pendingIndex = index
    this.adapter.go(index - this.index)
  }

  private syncScreen(): void {
    if (this.handlingBack || this.pendingIndex !== null) return
    const forward = this.forwardRequested
    this.forwardRequested = false
    if (this.entries[this.index] === this.screen) return
    const previous = forward ? -1 : this.previousIndex(this.screen, this.index)
    if (previous >= 0) {
      this.moveTo(previous)
      return
    }
    this.entries = [...this.entries.slice(0, this.index + 1), this.screen]
    this.index++
    this.adapter.push(this.entry(this.index))
  }

  screenChanged(screen: string, forward = false): void {
    this.screen = screen
    this.forwardRequested = forward
    this.syncScreen()
  }

  // runBack must commit the existing business back action synchronously.
  popState(state: unknown, runBack: () => void): void {
    const entry = readShowcaseHistoryEntry(state)
    const owned = entry?.session === this.session && entry.index < this.entries.length &&
      this.entries[entry.index] === entry.screen

    if (this.pendingIndex !== null && owned && entry.index === this.pendingIndex) {
      this.index = entry.index
      this.pendingIndex = null
      this.syncScreen()
      return
    }
    this.pendingIndex = null

    if (owned && entry.index === this.index) return
    if (owned && entry.index > this.index) {
      // Browser forward cannot recreate the business context of an edited screen.
      const currentIndex = this.index
      this.index = entry.index
      this.moveTo(currentIndex)
      return
    }
    if (this.screen === 'Home' && !owned) return

    const oldIndex = this.index
    if (owned) this.index = entry.index
    this.handlingBack = true
    try {
      if (this.screen !== 'Home') runBack()
    } finally {
      this.handlingBack = false
    }

    if (!owned) {
      // An external same-document entry was reached. Re-establish a safe boundary.
      this.entries = ['Home']
      this.index = 0
      this.adapter.replace(this.entry(0))
      if (this.screen !== 'Home') {
        this.entries.push(this.screen)
        this.index = 1
        this.adapter.push(this.entry(1))
      }
      return
    }

    if (this.entries[this.index] === this.screen) return
    if (this.screen === this.entries[oldIndex]) {
      // A draft confirmation or another blocker kept the current screen open.
      this.moveTo(oldIndex)
      return
    }
    const previous = this.previousIndex(this.screen, this.index)
    if (previous >= 0) {
      this.moveTo(previous)
      return
    }
    // Some business returns target a screen outside the recorded path.
    this.entries = this.entries.slice(0, this.index + 1)
    this.entries[this.index] = this.screen
    this.adapter.replace(this.entry(this.index))
  }
}
