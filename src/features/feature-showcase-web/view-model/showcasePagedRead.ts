import type { ShowcasePaginationRuntimeState } from './showcaseViewModelUtils'

export type ShowcasePagedRead<T> = {
  rows: T[]
  nextOffset: number
  hasMore: boolean
}

export function pagedReadFirst<T>(rows: T[], pageSize: number): ShowcasePagedRead<T> {
  return { rows, nextOffset: rows.length, hasMore: rows.length >= pageSize }
}

export function pagedReadAppend<T>(
  current: ShowcasePagedRead<T>, page: T[], pageSize: number, id: (row: T) => string
): ShowcasePagedRead<T> {
  const rows = new Map(current.rows.map(row => [id(row), row]))
  for (const row of page) rows.set(id(row), row)
  return { rows: [...rows.values()], nextOffset: current.nextOffset + page.length, hasMore: page.length >= pageSize }
}

// Revalidate the same server window before replacing the displayed snapshot.
// Offsets count server rows, including duplicates removed from the display.
export async function refreshPagedRead<T>(
  read: (offset: number) => Promise<T[]>, pageSize: number, previous: ShowcasePagedRead<T> | undefined,
  id: (row: T) => string, current: () => boolean
): Promise<ShowcasePagedRead<T> | null> {
  const first = await read(0)
  if (!current()) return null
  let result = pagedReadFirst(first, pageSize)
  const target = previous?.nextOffset ?? 0
  while (result.hasMore && result.nextOffset < target) {
    const page = await read(result.nextOffset)
    if (!current()) return null
    result = pagedReadAppend(result, page, pageSize, id)
  }
  return result
}

export function pagedReadPagination<T>(snapshot: ShowcasePagedRead<T>): ShowcasePaginationRuntimeState {
  return { nextOffset: snapshot.nextOffset, hasMore: snapshot.hasMore, isLoadingMore: false }
}

export async function refreshPagedHead<T>(
  read: (offset: number) => Promise<T[]>, pageSize: number, previous: ShowcasePagedRead<T> | undefined,
  id: (row: T) => string, current: () => boolean, full: boolean
): Promise<ShowcasePagedRead<T> | null> {
  const first = await read(0)
  if (!current()) return null
  const sameHead = previous && first.length === Math.min(previous.nextOffset, pageSize) &&
    first.every((row, index) => previous.rows[index] && id(row) === id(previous.rows[index]))
  if (!full && sameHead && previous.nextOffset > pageSize) {
    return { ...previous, rows: [...first, ...previous.rows.slice(pageSize)] }
  }
  return refreshPagedRead(offset => offset === 0 ? Promise.resolve(first) : read(offset),
    pageSize, previous, id, current)
}
