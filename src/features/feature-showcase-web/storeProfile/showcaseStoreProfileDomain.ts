import { imageVariantUrls } from '../showcaseImageVariantMap'
import type { ShowcaseImageVariants } from '../showcaseModels'

export function isStoreProfileWebUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      Boolean(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

export function storeProfileMapUrl(address: string, mapUrl: string): string {
  const link = mapUrl.trim()
  if (isStoreProfileWebUrl(link)) return link
  const query = address.trim()
  return query ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query) : ''
}

export function storeProfileImageUrls(
  logo: string,
  covers: string,
  logoVariants?: ShowcaseImageVariants | null,
  coverVariants?: ShowcaseImageVariants | null
): string[] {
  const values = [
    logo, ...covers.split(/\n|\\n/),
    ...imageVariantUrls(logoVariants), ...imageVariantUrls(coverVariants)
  ]
  return Array.from(new Set(values.filter((value): value is string =>
    typeof value === 'string' && isStoreProfileWebUrl(value)
  ).map(value => value.trim())))
}

export function hasOnlyRemoteStoreProfileImages(
  logo: string,
  covers: string,
  logoVariants?: ShowcaseImageVariants | null,
  coverVariants?: ShowcaseImageVariants | null
): boolean {
  const values = [logo, ...covers.split(/\n|\\n/),
    ...imageVariantUrls(logoVariants), ...imageVariantUrls(coverVariants)]
  return values.every(value => value == null || value === '' || isStoreProfileWebUrl(value))
}
