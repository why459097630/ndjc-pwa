import { webhook, worker } from './events'
import { Failure, reply } from './runtime'

export async function handlePaymentEvent(req: Request, kind: 'webhook' | 'worker'): Promise<Response> {
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405)
  try {
    return await (kind === 'webhook' ? webhook(req) : worker(req))
  } catch (error) {
    return reply({ error: error instanceof Failure ? error.code : 'request_failed' },
      error instanceof Failure ? error.status : 500)
  }
}
