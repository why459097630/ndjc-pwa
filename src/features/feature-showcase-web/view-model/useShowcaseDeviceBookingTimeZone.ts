'use client'

import { useEffect, useState } from 'react'
import { readDeviceBookingTimeZone } from '../booking/showcaseBookingTimeZoneDomain'

export function useShowcaseDeviceBookingTimeZone(): string {
  const [zone, setZone] = useState('')
  useEffect(() => { setZone(readDeviceBookingTimeZone()) }, [])
  return zone
}
