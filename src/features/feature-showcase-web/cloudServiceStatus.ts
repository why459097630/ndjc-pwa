import type { ShowcaseCloudStatusUi } from '@/contracts/showcase-ui/common'
import { renewalAvailability, renewalTimeState } from './cloudRenewalDomain'

export function formatCloudServiceDate(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return ''
  return new Date(value).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
  })
}

export function cloudDaysRemainingLabel(end: string | null | undefined, now: number): string {
  const days = renewalTimeState(end || null, now).daysLeft
  return days === null ? '' : days === 0 ? 'Expired' : days + (days === 1 ? ' day left' : ' days left')
}

export function buildCloudServiceStatusCard(input: {
  storeId: string; serviceStatus: string; serviceEndAt: string | null; deleteAt: string | null
  planLabel?: string; canWrite?: boolean
}, now: number): ShowcaseCloudStatusUi {
  const rawStatus = input.serviceStatus.trim().toLowerCase()
  const status = rawStatus === 'readonly' ? 'read_only' : rawStatus
  const availability = renewalAvailability(status, input.serviceEndAt, input.deleteAt, now)
  const expired = renewalTimeState(input.serviceEndAt, now).daysLeft === 0
  const deleted = status === 'deleted'
  const unavailable = availability === 'unavailable'
  const readOnly = status === 'read_only' || expired
  const notWritable = status === 'active' && input.canWrite === false && !readOnly
  const statusLabel = deleted ? 'Deleted' : unavailable ? 'Unavailable' :
    availability === 'unknown' ? 'Unknown' : readOnly ? 'Read only' :
      notWritable ? 'Cloud Active · Not writable' : 'Cloud Active'
  return {
    storeId: input.storeId, planLabel: input.planLabel || '', statusLabel,
    statusTone: deleted || unavailable || availability === 'unknown' ? 'muted' :
      readOnly || notWritable ? 'warning' : 'active',
    daysRemainingLabel: unavailable ? '' : cloudDaysRemainingLabel(input.serviceEndAt, now),
    serviceEndAtLabel: formatCloudServiceDate(input.serviceEndAt),
    deleteAtLabel: formatCloudServiceDate(input.deleteAt),
    canWrite: input.canWrite ?? (status === 'active' && !readOnly && !unavailable)
  }
}
