import React from 'react'
import { getPickerPopupPosition } from './showcasePickerPosition'

type PopupPosition = ReturnType<typeof getPickerPopupPosition>

export function usePickerPopupAlignment(open: boolean, position: PopupPosition | null,
  setPosition: React.Dispatch<React.SetStateAction<PopupPosition | null>>,
  trigger: React.RefObject<HTMLButtonElement | null>, popup: React.RefObject<HTMLDivElement | null>, preferredWidth: number) {
  const hasPopup = position !== null
  React.useLayoutEffect(() => {
    if (!open || !hasPopup || !popup.current || !trigger.current) return
    const popupElement = popup.current
    const triggerElement = trigger.current
    const alignPopup = () => {
      const height = popupElement.getBoundingClientRect().height
      if (!height) return
      const next = getPickerPopupPosition(triggerElement, preferredWidth, height)
      setPosition(previous => previous && previous.top === next.top && previous.left === next.left && previous.width === next.width
        ? previous : next)
    }
    alignPopup()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(alignPopup)
    observer?.observe(popupElement)
    window.addEventListener('resize', alignPopup)
    window.addEventListener('scroll', alignPopup, true)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', alignPopup)
      window.removeEventListener('scroll', alignPopup, true)
    }
  }, [open, hasPopup, setPosition, trigger, popup, preferredWidth])
}
