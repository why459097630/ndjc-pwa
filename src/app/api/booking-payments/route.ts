import { handlePaymentAction } from '@/server/booking-payments/handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const POST = handlePaymentAction
