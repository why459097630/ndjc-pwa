// Shared PWA colors. Keep semantic and media colors separate from this palette.
const accent = '#596BDB'
const softSurface = '#F8FAFC'
const mutedControlText = '#64748B'
const overlay = 'rgba(15, 23, 42, 0.32)'

export const NDJC_UI_COLORS = {
  outerBackground: '#DCE3EA',
  pageBackground: '#F1F5F9',
  cardBackground: '#FFFFFF',
  inputBackground: '#FFFFFF',
  modalBackground: '#FFFFFF',
  navigationBackground: softSurface,
  sheetBackground: softSurface,
  overlay,
  sheetBackdrop: overlay,
  sheetHandle: '#CBD5E1',
  accent,
  mutedControlText,
  disabledText: '#94A3B8',
  border: '#DCE3EA',
  titleText: '#0F172A',
  sectionTitleText: accent,
  adminEntryIcon: '#64748B',
  sortUnselectedText: mutedControlText,
  bodyText: '#334155'
} as const
