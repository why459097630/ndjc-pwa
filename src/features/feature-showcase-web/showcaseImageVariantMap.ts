import type { ShowcaseImageVariants, ShowcaseImageVariantUrls } from '../../contracts/showcase-ui/common'

const fields = ['originalUrl', 'largeUrl', 'mediumUrl', 'thumbUrl', 'blurDataUrl'] as const

export function parseImageVariantMap(input: unknown): Record<string, ShowcaseImageVariantUrls> | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const result: Record<string, ShowcaseImageVariantUrls> = {}
  for (const [url, value] of Object.entries(input)) {
    if (!/^https?:\/\//i.test(url) || !value || typeof value !== 'object' || Array.isArray(value)) continue
    const record = value as Record<string, unknown>
    const flat = Object.fromEntries(fields.map(field => [
      field, typeof record[field] === 'string' && /^https?:\/\//i.test(record[field] as string) ? record[field] : null
    ])) as ShowcaseImageVariantUrls
    if (fields.some(field => flat[field])) result[url] = flat
  }
  return Object.keys(result).length ? result : undefined
}

export function imageVariantUrls(variants: ShowcaseImageVariants | null | undefined): string[] {
  if (!variants) return []
  return [...fields.map(field => variants[field]),
    ...Object.values(variants.byUrl || {}).flatMap(item => fields.map(field => item[field]))]
    .filter((url): url is string => Boolean(url))
}

function flatVariants(variants: ShowcaseImageVariants): ShowcaseImageVariantUrls {
  return Object.fromEntries(fields.map(field => [field, variants[field]])) as ShowcaseImageVariantUrls
}

export function variantsForImageUrl(
  url: string, variants: ShowcaseImageVariants | null | undefined
): ShowcaseImageVariantUrls | null {
  if (!variants) return null
  if (variants.byUrl?.[url]) return variants.byUrl[url]
  return fields.some(field => variants[field] === url) ? flatVariants(variants) : null
}

export function mergeImageVariantMap(
  images: ReadonlyArray<{ url: string; variants: ShowcaseImageVariants | null }>,
  previous: ShowcaseImageVariants | null | undefined
): ShowcaseImageVariants | null {
  if (!images.length) return null
  const entries = images.map(image => ({
    url: image.url,
    variants: variantsForImageUrl(image.url, previous) || (image.variants ? flatVariants(image.variants) : null)
  }))
  const first = entries[0].variants
  if (!first) return null
  const byUrl = parseImageVariantMap(Object.fromEntries(entries.filter(item => item.variants).map(item => [item.url, item.variants])))
  return { ...first, ...(entries.length > 1 && byUrl ? { byUrl } : {}) }
}
