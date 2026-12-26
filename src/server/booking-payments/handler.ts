import { merchantAction } from './accounts'
import { Failure, reply } from './runtime'

export async function handlePaymentAction(req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405)
    const input = await req.json().catch(() => null)
    const store = typeof input?.storeId === 'string' ? input.storeId.trim() : ''
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(store)) throw new Failure(400, 'invalid_store')
    return reply(await merchantAction(req, input, store))
  } catch (error) {
    return reply({ error: error instanceof Failure ? error.code : 'request_failed' },
      error instanceof Failure ? error.status : 500)
  }
}
