import { z } from 'zod'
import { Failure, url } from '../booking-payments/runtime'
import { newId, one, rpc, scoped, text, uuid, version, type Operation } from './operations'
import { paymentAction } from './payment-bridge'
import { userRequest } from './security'

const numericVersion = z.number().int().nonnegative().safe()
const deposit = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('default') }).strict(),
  z.object({ mode: z.literal('fixed'), value: z.number().int().min(1).max(99999999) }).strict(),
  z.object({ mode: z.literal('percent'), value: z.number().int().min(1).max(100) }).strict()
])
const item = z.object({ name: text(100), description: text(200), categoryId: uuid,
  price: z.number().positive().finite(), discountPrice: z.number().positive().finite().nullable(),
  durationMinutes: z.number().int().min(1).max(1440).nullable(), recommended: z.boolean(),
  soldOut: z.boolean(), hidden: z.boolean(), tags: z.array(text(50)).max(20),
  depositRequired: z.boolean(), deposit,
  imageUrls: z.array(z.string().url()).min(1).max(9).optional()
}).strict().refine(v => v.discountPrice === null || v.discountPrice < v.price)
function validImage(value: string, store: string) {
  try {
    const u = new URL(value), base = new URL(url())
    return u.origin === base.origin && !u.username && !u.password && !u.search && !u.hash &&
      u.pathname.startsWith('/storage/v1/object/public/dish-images/' + store + '/') &&
      !decodeURIComponent(u.pathname).split('/').some(p => p === '..' || p === '.')
  } catch { return false }
}
export const catalogOperations: Record<string, Operation> = {
  category_change: {
    schema: z.object({ action: z.enum(['create','rename','delete']), id: uuid.nullable(),
      expectedName: text(100).nullable(), name: text(100).nullable() }).strict()
      .refine(v => v.action === 'create' ? v.id === null && v.name !== null :
        v.id !== null && v.expectedName !== null && (v.action === 'delete' || v.name !== null)),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_mutate_category', {
      p_store_id: store, p_action: a.action, p_category_id: a.id, p_expected_name: a.expectedName, p_name: a.name })
  },
  category_reorder: {
    schema: z.object({ expectedIds: z.array(uuid).max(500), orderedIds: z.array(uuid).max(500) }).strict()
      .refine(v => v.expectedIds.length === v.orderedIds.length &&
        new Set(v.expectedIds).size === v.expectedIds.length && new Set(v.orderedIds).size === v.orderedIds.length &&
        v.orderedIds.every(id => v.expectedIds.includes(id))),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_reorder_categories', {
      p_store_id: store, p_expected_ids: a.expectedIds, p_ordered_ids: a.orderedIds })
  },
  item_save: {
    schema: z.object({ id: uuid.optional(), expectedUpdatedAt: numericVersion.optional(), item }).strict()
      .refine(v => Boolean(v.id) === (v.expectedUpdatedAt !== undefined) && (Boolean(v.id) || Boolean(v.item.imageUrls))),
    run: async (ctx, store, a) => {
      const v = a.item, category = await one(ctx, 'categories', store, v.categoryId)
      const previous = a.id ? await one(ctx, 'dishes', store, a.id) : null
      const imageRows = a.id ? await userRequest(ctx.token, 'dish_images?' + scoped(store) +
        '&dish_id=eq.' + a.id + '&select=image_url&order=sort_order.asc') : []
      const images: string[] = v.imageUrls ?? (imageRows as { image_url: string }[]).map(r => r.image_url)
      if (!images.length || new Set(images).size !== images.length || images.some(i => !validImage(i, store)))
        throw new Failure(400, 'invalid_item_images')
      const id = a.id || newId()
      return rpc(ctx, 'ndjc_save_catalog_item_with_deposit', { p_store_id: store, p_category_name: category.name,
        p_image_urls: images, p_dish: { id, category_id: v.categoryId, name: v.name, description: v.description,
          price: v.price, discount_price: v.discountPrice, booking_duration_minutes: v.durationMinutes,
          recommended: v.recommended, sold_out: v.soldOut, hidden: v.hidden, tags: v.tags,
          booking_deposit_required: v.depositRequired, booking_deposit_mode: v.deposit.mode,
          booking_deposit_value: v.deposit.mode === 'default' ? null : v.deposit.value,
          image_variants: previous && previous.image_url === images[0] ? previous.image_variants : null,
          expected_updated_at: a.expectedUpdatedAt ?? null, updated_at: Date.now(),
          name_changed: !previous || previous.name !== v.name,
          description_changed: !previous || previous.description !== v.description, edit_language: 'default' } })
    }
  },
  item_delete: {
    schema: z.object({ id: uuid, expectedUpdatedAt: numericVersion }).strict(),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_delete_catalog_item', {
      p_store_id: store, p_id: a.id, p_expected_updated_at: a.expectedUpdatedAt })
  },
  deposit_settings_save: {
    schema: z.object({ expectedUpdatedAt: version.nullable(), enabled: z.boolean(),
      currency: z.enum(['usd','eur','gbp','jpy','cad','aud']), cancelNoticeHours: z.number().int().min(0).max(168),
      mode: z.enum(['fixed','percent']), value: z.number().int().min(1).max(99999999)
    }).strict().refine(v => v.mode !== 'percent' || v.value <= 100),
    run: (ctx, store, a) => paymentAction(ctx, store, 'save_deposit_rules', {
      enabled: a.enabled, currency: a.currency, cancelNoticeHours: a.cancelNoticeHours,
      mode: a.mode, value: a.value, expectedVersion: a.expectedUpdatedAt })
  }
}
