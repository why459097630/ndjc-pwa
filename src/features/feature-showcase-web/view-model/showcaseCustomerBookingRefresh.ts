import { pagedReadAppend, pagedReadFirst, type ShowcasePagedRead } from './showcasePagedRead'

// Revalidate the loaded window in bounded batches. Publish only a complete snapshot.
export async function refreshCustomerBookingWindow<T>(
  read: (offset: number) => Promise<T[]>,
  pageSize: number,
  previous: ShowcasePagedRead<T> | undefined,
  id: (row: T) => string,
  current: () => boolean
): Promise<ShowcasePagedRead<T> | null> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Invalid booking page size.')
  if (!current()) return null
  const first = await read(0)
  if (!current()) return null
  let result = pagedReadFirst(first, pageSize)
  const target = previous?.nextOffset ?? 0
  const concurrency = 3
  for (let offset = pageSize; result.hasMore && offset < target; offset += pageSize * concurrency) {
    const offsets: number[] = []
    for (let next = offset; next < target && offsets.length < concurrency; next += pageSize) offsets.push(next)
    const pages = await Promise.all(offsets.map(read))
    if (!current()) return null
    for (const page of pages) {
      result = pagedReadAppend(result, page, pageSize, id)
      if (!result.hasMore) break
    }
  }
  return result
}
