import { handlePaymentEvent } from '@/server/booking-payments/event-handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export function POST(request: Request) { return handlePaymentEvent(request, 'webhook') }
