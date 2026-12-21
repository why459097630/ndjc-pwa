import { resolveStorePwaProfile } from '@/pwa/storePwaManifest'
import { isStoreIconSourceAllowed, type StoreIconVariant } from '@/pwa/storePwaIconUrl'
import { readStoreIcon, renderRoundedStoreIcon } from '@/pwa/storePwaIconImage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ storeId: string; variant: string }> }) {
  const { storeId, variant } = await context.params
  if (!['any-192', 'any-512', 'maskable-192', 'maskable-512'].includes(variant))
    return new Response(null, { status: 404 })
  try {
    const profile = await resolveStorePwaProfile(storeId)
    const source = profile.iconVariants.icon512
    if (!isStoreIconSourceAllowed(source)) return new Response(null, { status: 404 })
    const png = await renderRoundedStoreIcon(await readStoreIcon(source), variant as StoreIconVariant, profile.backgroundColor)
    return new Response(new Uint8Array(png), { headers: {
      'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff'
    } })
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
