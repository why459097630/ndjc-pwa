import { imageVariantUrls } from '../showcaseImageVariantMap'
import { loadAnnouncementImageCleanupQueue, saveAnnouncementImageCleanupQueue, type ShowcaseImageVariants } from '../showcaseModels'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'

const active = new Set<string>()

export function announcementImageUrls(cover: string | null, variants?: ShowcaseImageVariants | null): string[] {
  return Array.from(new Set([cover, ...imageVariantUrls(variants)].filter((url): url is string => Boolean(url))))
}

export function queueAnnouncementImageCleanup(storeId: string, urls: string[]): void {
  const candidates = urls.filter(url => {
    try {
      const path = new URL(url).pathname
      return path.includes('/storage/v1/object/public/announcement-images/') &&
        /\/image_[0-9a-f-]+-(original|large|medium|thumb|blur)\.jpg$/i.test(path)
    } catch { return false }
  })
  if (candidates.length) saveAnnouncementImageCleanupQueue(storeId, [...loadAnnouncementImageCleanupQueue(storeId), ...candidates])
}

export async function flushAnnouncementImageCleanup(storeId: string, repository: ShowcaseCloudRepository): Promise<void> {
  if (active.has(storeId)) return
  active.add(storeId)
  try {
    const removed = new Set<string>()
    for (const url of loadAnnouncementImageCleanupQueue(storeId)) {
      try {
        if (await repository.deleteUnpublishedAnnouncementUpload(storeId, url)) removed.add(url)
      } catch { /* Retain the URL for the next merchant session. */ }
    }
    saveAnnouncementImageCleanupQueue(storeId, loadAnnouncementImageCleanupQueue(storeId).filter(url => !removed.has(url)))
  } finally { active.delete(storeId) }
}
