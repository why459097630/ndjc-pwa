// In-memory, bounded cache for completed read results. Owners choose identity and query keys.
export class ShowcaseReadCache<T> {
  private readonly entries = new Map<string, T>()
  private generation = 0

  constructor(private readonly capacity = 32) {}

  get(key: string): T | undefined {
    const value = this.entries.get(key)
    if (value !== undefined) {
      this.entries.delete(key)
      this.entries.set(key, value)
    }
    return value
  }

  version(): number {
    return this.generation
  }

  set(key: string, value: T, version: number): void {
    if (version !== this.generation) return
    this.entries.delete(key)
    this.entries.set(key, value)
    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
  }

  clear(): void {
    this.generation += 1
    this.entries.clear()
  }
}

export function showcaseReadKey(...parts: unknown[]): string {
  return JSON.stringify(parts, (_key, value: unknown) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    }
    return value
  })
}
