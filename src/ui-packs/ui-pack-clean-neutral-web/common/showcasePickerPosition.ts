export function getPickerPopupPosition(trigger: HTMLElement, preferredWidth: number, preferredHeight: number) {
  const rect = trigger.getBoundingClientRect()
  const surface = trigger.closest('.ndjc-unified-background, .ndjc-phone-surface')?.getBoundingClientRect()
  const leftEdge = Math.max(0, surface?.left ?? 0) + 12
  const rightEdge = Math.min(window.innerWidth, surface?.right ?? window.innerWidth) - 12
  const width = Math.max(0, Math.min(preferredWidth, rightEdge - leftEdge))
  const height = Math.min(preferredHeight, window.innerHeight - 24)
  return {
    width,
    left: Math.max(leftEdge, Math.min(rect.left, rightEdge - width)),
    top: Math.max(12, Math.min(rect.bottom + 8 + height <= window.innerHeight - 12
      ? rect.bottom + 8 : rect.top - height - 8, window.innerHeight - height - 12))
  }
}
