import { authorize, inspectAuthorization, handleFailure } from '@/server/merchant-mcp/oauth'
export const runtime = 'nodejs'
export async function GET(req: Request) {
  try { return await inspectAuthorization(req) } catch (e) { return handleFailure(e) }
}
export async function POST(req: Request) {
  try { return await authorize(req) } catch (e) { return handleFailure(e) }
}
