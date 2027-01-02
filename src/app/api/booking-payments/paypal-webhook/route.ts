import { paypalWebhook } from '@/server/paypal-deposits/events'
import { Failure, reply } from '@/server/booking-payments/runtime'

export const runtime = 'nodejs'
export async function POST(req: Request) {
  try { return await paypalWebhook(req) }
  catch (error) {
    return reply({ error: error instanceof Failure ? error.code : 'request_failed' },
      error instanceof Failure ? error.status : 500)
  }
}
