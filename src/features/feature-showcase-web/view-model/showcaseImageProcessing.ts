export type ImageProcessingSpec = {
  name: 'original' | 'large' | 'medium' | 'thumb' | 'blur'
  maxLongEdge: number
  jpegQuality: number
}

export const MAX_IMAGE_PIXELS = 40_000_000

export function imageTargetSize(width: number, height: number, maxLongEdge: number): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
      !Number.isFinite(maxLongEdge) || maxLongEdge <= 0) throw new Error('Image size could not be read.')
  if (width * height > MAX_IMAGE_PIXELS) throw new Error('Image dimensions are too large.')
  const scale = Math.min(1, maxLongEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Decode once and encode each unique size directly from the source.
export async function prepareShowcaseImageVariants(
  file: Blob, specs: readonly ImageProcessingSpec[], preserveTransparency = false
): Promise<Map<ImageProcessingSpec['name'], Blob>> {
  if (typeof window === 'undefined' || typeof document === 'undefined') throw new Error('Image compression is not available.')
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Image decode failed.'))
      img.src = url
    })
    const width = image.naturalWidth
    const height = image.naturalHeight
    const encoded = new Map<string, Blob>()
    const result = new Map<ImageProcessingSpec['name'], Blob>()
    for (const spec of specs) {
      const target = imageTargetSize(width, height, spec.maxLongEdge)
      const type = preserveTransparency ? 'image/png' : 'image/jpeg'
      const key = [target.width, target.height, type, preserveTransparency ? '' : spec.jpegQuality].join(':')
      let blob = encoded.get(key)
      if (!blob) {
        const canvas = document.createElement('canvas')
        canvas.width = target.width
        canvas.height = target.height
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Image compression failed.')
        if (!preserveTransparency) {
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, canvas.width, canvas.height)
        }
        context.drawImage(image, 0, 0, target.width, target.height)
        blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => {
          if (!value || value.type !== type) reject(new Error('Image compression failed.'))
          else resolve(value)
        }, type, spec.jpegQuality))
        if (blob.size > 12 * 1024 * 1024) throw new Error('Processed image is too large.')
        encoded.set(key, blob)
      }
      result.set(spec.name, blob)
    }
    return result
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Keep source bytes while an editor is open. The existing persisted preview remains
// usable after a reload when the in-memory source is no longer available.
const draftSources = new Map<string, Blob>()

export function rememberImageDraftSource(previewUrl: string, source: Blob): void {
  draftSources.delete(previewUrl)
  draftSources.set(previewUrl, source)
  while (draftSources.size > 32) draftSources.delete(draftSources.keys().next().value!)
}

export function imageDraftSource(previewUrl: string): Blob | undefined {
  return draftSources.get(previewUrl)
}
