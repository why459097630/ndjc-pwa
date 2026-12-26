'use client'

import { useEffect, useState } from 'react'
import { calendarToday } from '../booking/showcaseBookingCalendarDomain'

export function merchantBookingTimeZone(timeZone?: string | null): string {
  try {
    if (timeZone) {
      new Intl.DateTimeFormat('en', { timeZone }).format()
      return timeZone
    }
  } catch { /* Fall back to UTC for an invalid setting. */ }
  return 'UTC'
}

export function useShowcaseMerchantBookingToday(timeZone?: string | null): string {
  const zone = merchantBookingTimeZone(timeZone)
  const [date, setDate] = useState(() => calendarToday(zone))
  useEffect(() => {
    const update = () => setDate(calendarToday(zone))
    update()
    const timer = window.setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [zone])
  return date
}
