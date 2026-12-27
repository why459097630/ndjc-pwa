import React from 'react'
import { formatDepositAmount, type BookingDepositSummary } from '@/contracts/showcase-ui/bookingPayments'
import { CustomerBookingDetailInfoLine } from '../common/showcaseBooking'

export const bookingDepositPaymentDisclosure =
  'Your deposit is paid directly to the business. For booking, payment or refund questions, please contact the business.'

export const bookingDepositHistoryDisclosure =
  'The business collected your deposit. For payment or refund questions, please contact the business.'

const labels: Record<BookingDepositSummary['state'], string> = {
  awaiting: 'Awaiting payment', paid: 'Paid', expired: 'Expired',
  refund_pending: 'Refund pending', refunded: 'Refunded', retained: 'Retained',
  refund_failed: 'Refund needs attention', partially_refunded: 'Partially refunded'
}

export function BookingDepositInfo({ deposit, unavailable, refundPolicy, refundDeadline }: {
  deposit?: BookingDepositSummary; unavailable?: boolean; refundPolicy?: string; refundDeadline?: string
}) {
  if (unavailable) return <CustomerBookingDetailInfoLine label="Deposit" value="Payment status unavailable. Refresh bookings to retry." />
  if (!deposit) return null
  const money = (amount: number) => formatDepositAmount(amount, deposit.currency) + ' ' + deposit.currency.toUpperCase()
  return <>
    <CustomerBookingDetailInfoLine label="Deposit" value={money(deposit.amountMinor) + ' · ' + labels[deposit.state]} />
    {refundPolicy && <CustomerBookingDetailInfoLine label="Refund rule" value={refundPolicy} maxLines={null} />}
    {refundDeadline && <CustomerBookingDetailInfoLine label="Refund deadline" value={refundDeadline} maxLines={null} />}
    {deposit.refundedMinor > 0 && <CustomerBookingDetailInfoLine label="Refunded" value={money(deposit.refundedMinor)} />}
  </>
}
