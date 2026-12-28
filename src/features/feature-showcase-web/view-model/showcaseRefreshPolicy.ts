// Resume thresholds govern background revalidation only. Explicit refresh and
// network reconnection remain separate from this policy.
const resumeAfterMs: Record<string, number> = {
  Home: 60_000, Detail: 60_000, Favorites: 60_000, AdminItems: 60_000,
  AdminCategories: 60_000, StoreProfileView: 60_000, Announcements: 60_000,
  Admin: 30_000, CustomerBookings: 30_000, CustomerBookingDetails: 30_000,
  AdminAppointmentManager: 30_000, AdminBookingDetails: 30_000,
  ChatSearchResults: 30_000, ChatMedia: 60_000,
  AdminBookingSettings: 60_000, AdminEmployeeManager: 60_000
}

export function shouldRefreshShowcaseOnResume(screen: string, backgroundMs: number): boolean {
  const threshold = resumeAfterMs[screen]
  return threshold !== undefined && Number.isFinite(backgroundMs) && backgroundMs >= threshold
}
