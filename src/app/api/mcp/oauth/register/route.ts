import { register, handleFailure } from '@/server/merchant-mcp/oauth'
export const runtime = 'nodejs'
export async function POST(req: Request) {
  try { return await register(req) } catch (e) { return handleFailure(e) }
}
