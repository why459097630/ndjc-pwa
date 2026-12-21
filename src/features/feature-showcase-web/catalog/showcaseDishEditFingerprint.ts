export type DishEditFields = {
  name: string
  description: string
  category: string | null
  originalPrice: string
  discountPrice: string
  bookingDuration: string
  bookingDepositRequired?: boolean
  recommended: boolean
  hidden: boolean
  images: string[]
}

export function dishEditFingerprint(fields: DishEditFields): string {
  return JSON.stringify([
    fields.name.trim(),
    fields.description.trim(),
    fields.category?.trim() || null,
    fields.originalPrice.trim(),
    fields.discountPrice.trim(),
    fields.bookingDuration.trim(),
    Boolean(fields.bookingDepositRequired),
    fields.recommended,
    fields.hidden,
    fields.images
  ])
}

export const EMPTY_DISH_EDIT_FINGERPRINT = dishEditFingerprint({
  name: '', description: '', category: null, originalPrice: '', discountPrice: '',
  bookingDuration: '', bookingDepositRequired: false, recommended: false, hidden: false, images: []
})
