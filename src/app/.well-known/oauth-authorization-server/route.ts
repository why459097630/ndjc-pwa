import { authorizationMetadata, handleFailure } from '@/server/merchant-mcp/oauth'
export function GET() { try { return authorizationMetadata() } catch (e) { return handleFailure(e) } }
