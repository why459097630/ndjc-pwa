'use client'
import { useMerchantConnections } from '@/features/merchant-mcp/useMerchantConnections'
import { ConnectionsScreen } from '@/ui-packs/ui-pack-clean-neutral-web/merchant-mcp/ConnectionsScreen'
export default function Page() { return <ConnectionsScreen state={useMerchantConnections()} /> }
