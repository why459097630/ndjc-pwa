import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isStoreIconSourceAllowed, type StoreIconVariant } from './storePwaIconUrl'

const MAX_BYTES = 8 * 1024 * 1024

async function optimizeStoreIconPng(input: Buffer, size: number): Promise<Buffer> {
  const lossless = await sharp(input).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer()
  if (lossless.length <= (size >= 512 ? 150 : 40) * 1024) return lossless
  try {
    const indexed = await sharp(lossless).png({
      palette: true, colours: 256, quality: 90, compressionLevel: 9, adaptiveFiltering: true
    }).toBuffer()
    return indexed.length < lossless.length ? indexed : lossless
  } catch {
    return lossless
  }
}

export async function readStoreIcon(source: string): Promise<Buffer> {
  if (!isStoreIconSourceAllowed(source)) throw new Error('Unsupported icon source')
  if (source === '/icons/icon-512.png') return readFile(join(process.cwd(), 'public/icons/icon-512.png'))
  const response = await fetch(source, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!response.ok || !response.body || Number(response.headers.get('content-length') || 0) > MAX_BYTES)
    throw new Error('Icon unavailable')
  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) throw new Error('Icon too large')
      chunks.push(Buffer.from(value))
    }
  } finally { await reader.cancel().catch(() => {}) }
  return Buffer.concat(chunks)
}

export async function renderRoundedStoreIcon(input: Buffer, variant: StoreIconVariant): Promise<Buffer> {
  const size = variant === 'any-192' ? 192 : 512
  const radius = Math.round(size * 0.20)
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="white"/></svg>`)
  const png = await sharp(input, { limitInputPixels: 25_000_000 }).rotate()
    .resize(size, size, { fit: 'cover' }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
  return optimizeStoreIconPng(png, size)
}

export async function renderMaskableStoreIcon(input: Buffer, size: 192 | 512, background: string): Promise<Buffer> {
  const color = /^#[0-9a-f]{6}$/i.test(background) ? background : '#ffffff'
  // A square with this width fits inside the central circle of radius 40%.
  const inner = Math.floor(size * 0.56)
  const artwork = await sharp(input, { limitInputPixels: 25_000_000 }).rotate()
    .resize(inner, inner, { fit: 'cover' }).flatten({ background: color }).png().toBuffer()
  const png = await sharp({ create: { width: size, height: size, channels: 3, background: color } })
    .composite([{ input: artwork, gravity: 'centre' }]).png().toBuffer()
  return optimizeStoreIconPng(png, size)
}
