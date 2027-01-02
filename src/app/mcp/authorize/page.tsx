'use client'
import { useMerchantAuthorization } from '@/features/merchant-mcp/useMerchantAuthorization'
import { AuthorizationScreen } from '@/ui-packs/ui-pack-clean-neutral-web/merchant-mcp/AuthorizationScreen'
export default function Page() {
  const state = useMerchantAuthorization()
  return <AuthorizationScreen state={state} />
}
