import { resourceMetadata, handleFailure } from '@/server/merchant-mcp/oauth'
export function GET() { try { return resourceMetadata() } catch (e) { return handleFailure(e) } }
