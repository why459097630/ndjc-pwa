export const SHOWCASE_MIN_PASSWORD_LENGTH = 8

export function validateShowcasePasswordChange(current: string, next: string, confirm: string): string | null {
  if (!current.trim() || !next.trim() || !confirm.trim()) return 'Please fill all fields.'
  if (next.length < SHOWCASE_MIN_PASSWORD_LENGTH) return 'New password must be at least 8 characters.'
  if (next !== confirm) return 'Passwords do not match.'
  if (current === next) return 'New password must differ from the current password.'
  return null
}
