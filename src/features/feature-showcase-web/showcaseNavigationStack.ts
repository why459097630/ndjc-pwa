// Stores actual visits, including distinct instances of the same screen.
export type ShowcaseNavigationEntry<Context> = {
  screen: string
  key: string
  context: Context
}

export class ShowcaseNavigationStack<Context> {
  private entries: ShowcaseNavigationEntry<Context>[]

  constructor(home: ShowcaseNavigationEntry<Context>, initial: ShowcaseNavigationEntry<Context> = home) {
    this.entries = [home]
    if (initial.key !== home.key) this.entries.push(initial)
  }

  get current(): ShowcaseNavigationEntry<Context> {
    return this.entries[this.entries.length - 1]
  }

  get previous(): ShowcaseNavigationEntry<Context> | null {
    return this.entries[this.entries.length - 2] ?? null
  }

  get index(): number {
    return this.entries.length - 1
  }

  visit(entry: ShowcaseNavigationEntry<Context>): void {
    if (this.current.key === entry.key) {
      this.entries[this.index] = entry
      return
    }
    this.entries.push(entry)
  }

  back(): ShowcaseNavigationEntry<Context> | null {
    if (!this.previous) return null
    this.entries.pop()
    return this.current
  }

  replace(entry: ShowcaseNavigationEntry<Context>): void {
    this.entries[this.index] = entry
  }

  reset(home: ShowcaseNavigationEntry<Context>): void {
    this.entries = [home]
  }
}
