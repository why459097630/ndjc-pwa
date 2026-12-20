import React from 'react'
import { formatDepositAmount, type BookingDepositSummary } from '@/contracts/showcase-ui/bookingPayments'
import { CustomerBookingDetailInfoLine } from '../common/showcaseBooking'

const labels: Record<BookingDepositSummary['state'], string> = {
  awaiting: 'Awaiting payment', paid: 'Paid', expired: 'Expired',
  refund_pending: 'Refund pending', refunded: 'Refunded', retained: 'Retained',
  refund_failed: 'Refund needs attention', partially_refunded: 'Partially refunded'
}

export function BookingDepositInfo({ deposit, unavailable }: { deposit?: BookingDepositSummary; unavailable?: boolean }) {
  if (unavailable) return <CustomerBookingDetailInfoLine label="Deposit" value="Payment status unavailable. Refresh bookings to retry." />
  if (!deposit) return null
  const money = (amount: number) => formatDepositAmount(amount, deposit.currency) + ' ' + deposit.currency.toUpperCase()
  return <>
    <CustomerBookingDetailInfoLine label="Deposit" value={money(deposit.amountMinor) + ' · ' + labels[deposit.state]} />
    {deposit.refundedMinor > 0 && <CustomerBookingDetailInfoLine label="Refunded" value={money(deposit.refundedMinor)} />}
  </>
}
