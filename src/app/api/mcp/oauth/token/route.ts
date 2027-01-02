import { token, handleFailure } from '@/server/merchant-mcp/oauth'
export const runtime = 'nodejs'
export async function POST(req: Request) {
  try { return await token(req) } catch (e) { return handleFailure(e) }
}
