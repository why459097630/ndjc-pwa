import { revoke, handleFailure } from '@/server/merchant-mcp/oauth'
export const runtime = 'nodejs'
export async function POST(req: Request) {
  try { return await revoke(req) } catch (e) { return handleFailure(e) }
}
