import { resolveStorePwaProfile } from '@/pwa/storePwaManifest'
import { isStoreIconSourceAllowed } from '@/pwa/storePwaIconUrl'
import { readStoreIcon, renderMaskableStoreIcon } from '@/pwa/storePwaIconImage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ storeId: string; size: string }> }) {
  const { storeId, size } = await context.params
  if (size !== '192' && size !== '512') return new Response(null, { status: 404 })
  try {
    const profile = await resolveStorePwaProfile(storeId)
    const source = profile.iconVariants.icon512
    if (!isStoreIconSourceAllowed(source)) return new Response(null, { status: 404 })
    const png = await renderMaskableStoreIcon(await readStoreIcon(source), size === '192' ? 192 : 512, profile.backgroundColor)
    return new Response(new Uint8Array(png), { headers: {
      'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff'
    } })
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
