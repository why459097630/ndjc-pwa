import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isStoreIconSourceAllowed, type StoreIconVariant } from './storePwaIconUrl'

const MAX_BYTES = 8 * 1024 * 1024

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

export async function renderRoundedStoreIcon(input: Buffer, variant: StoreIconVariant, background: string): Promise<Buffer> {
  const size = variant.endsWith('192') ? 192 : 512
  const maskable = variant.startsWith('maskable')
  // Keep rounded artwork inside the central safe circle for maskable icons.
  const artSize = maskable ? Math.round(size * 0.64) : size
  const radius = Math.round(artSize * 0.20)
  const mask = Buffer.from(`<svg width="${artSize}" height="${artSize}"><rect width="${artSize}" height="${artSize}" rx="${radius}" fill="white"/></svg>`)
  const art = await sharp(input, { limitInputPixels: 25_000_000 }).rotate()
    .resize(artSize, artSize, { fit: 'cover' }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
  if (!maskable) return art
  const color = /^#[0-9a-f]{6}$/i.test(background) ? background : '#ffffff'
  const offset = Math.floor((size - artSize) / 2)
  return sharp({ create: { width: size, height: size, channels: 4, background: color } })
    .composite([{ input: art, left: offset, top: offset }]).png().toBuffer()
}
