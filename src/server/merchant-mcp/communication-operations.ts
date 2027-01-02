import { z } from 'zod'
import { Failure, pwaOrigin, url } from '../booking-payments/runtime'
import { eq, newId, rpc, scoped, text, uuid, version, one, type Operation } from './operations'
import { userRequest } from './security'
import { isStoreProfileWebUrl } from '../../features/feature-showcase-web/storeProfile/showcaseStoreProfileDomain'

const identifier = z.string().min(1).max(150).regex(/^[a-zA-Z0-9_:-]+$/)
const cover = z.string().url()
function storeImage(value: string, store: string, bucket: string) {
  try {
    const u = new URL(value)
    return u.origin === new URL(url()).origin && !u.username && !u.password && !u.search && !u.hash &&
      u.pathname.startsWith('/storage/v1/object/public/' + bucket + '/' + store + '/') &&
      !decodeURIComponent(u.pathname).split('/').some(p => p === '.' || p === '..')
  } catch { return false }
}
async function conversation(token: string, store: string, id: string) {
  const rows = await userRequest(token, 'chat_conversations?' + scoped(store) +
    '&conversation_id=' + eq(id) + '&select=conversation_id,client_id&limit=1')
  if (!Array.isArray(rows) || !rows[0]?.client_id) throw new Failure(404, 'conversation_not_found')
  return rows[0] as { client_id: string }
}
async function coverVariants(token: string, store: string, a: { id?: string; coverUrl: string }) {
  if (!a.id) return null
  const old = await one({ token } as any, 'announcements', store, a.id)
  return old.cover_url === a.coverUrl ? old.cover_image_variants : null
}
const announcement = z.object({ id: uuid.optional(), expectedRevision: z.number().int().positive().nullable(),
  coverUrl: cover, body: z.string().trim().max(5000) }).strict()
  .refine(v => Boolean(v.id) || v.expectedRevision === null)
const profileChanges = z.object({
  title: text(100).optional(), subtitle: z.string().trim().max(150).optional(),
  description: z.string().trim().max(200).optional(), address: z.string().trim().max(500).optional(),
  hours: z.string().trim().max(200).optional(), mapUrl: z.string().max(2048).optional(),
  businessStatus: z.string().trim().max(100).optional(),
  logoUrl: cover.nullable().optional(), coverUrl: cover.nullable().optional(),
  contacts: z.array(z.object({ id: identifier, name: text(100), value: text(200) }).strict()).max(50).optional(),
  services: z.array(text(100)).max(100).optional()
}).strict().refine(v => Object.keys(v).length > 0)
export const communicationOperations: Record<string, Operation> = {
  chat_send: {
    schema: z.object({ conversationId: identifier, body: text(5000) }).strict(),
    run: async (ctx, store, a) => {
      const c = await conversation(ctx.token, store, a.conversationId)
      const id = newId(), now = Date.now()
      await userRequest(ctx.token, 'chat_messages', 'POST', { id, store_id: store, client_id: c.client_id,
        conversation_id: a.conversationId, role: 'merchant', direction: 'out', content: a.body,
        text: a.body, plain_text: a.body, has_images: false, image_urls: [], time_ms: now, is_read: false,
        sender_role: 'merchant', sender_id: ctx.user, body: a.body })
      // Match the PWA's conversation timestamp update. The message has already been sent.
      let conversationUpdated = true
      try {
        await userRequest(ctx.token, 'chat_conversations?' + scoped(store) +
          '&conversation_id=' + eq(a.conversationId), 'PATCH', { updated_at: new Date(now).toISOString() })
      } catch { conversationUpdated = false }
      return { messageId: id, sent: true, conversationUpdated }
    }
  },
  chat_thread_pin: {
    schema: z.object({ conversationId: identifier, pinned: z.boolean() }).strict(),
    run: async (ctx, store, a) => {
      await conversation(ctx.token, store, a.conversationId)
      return userRequest(ctx.token, 'chat_conversations?' + scoped(store) +
        '&conversation_id=' + eq(a.conversationId), 'PATCH', { pinned: a.pinned, updated_at: new Date().toISOString() })
    }
  },
  chat_thread_change: {
    schema: z.object({ conversationId: identifier, action: z.enum(['rename','archive']),
      alias: text(100).nullable() }).strict().refine(v => v.action !== 'rename' || v.alias !== null),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_merchant_chat_thread_action', {
      p_store_id: store, p_conversation_id: a.conversationId, p_action: a.action, p_alias: a.alias })
  },
  chat_mark_read: {
    schema: z.object({ conversationId: identifier, messageIds: z.array(identifier).min(1).max(100) }).strict(),
    run: async (ctx, store, a) => {
      const c = await conversation(ctx.token, store, a.conversationId)
      return rpc(ctx, 'ndjc_mark_visible_chat_messages_read', { p_store_id: store,
        p_conversation_id: a.conversationId, p_client_id: c.client_id, p_as_merchant: true, p_message_ids: a.messageIds })
    }
  },
  announcement_draft: {
    schema: announcement,
    run: async (ctx, store, a) => {
      if (!storeImage(a.coverUrl, store, 'announcement-images')) throw new Failure(400, 'invalid_cover')
      return rpc(ctx, 'ndjc_save_announcement_draft', { p_store: store, p_id: a.id || newId(),
        p_cover: a.coverUrl, p_variants: await coverVariants(ctx.token, store, a), p_body: a.body, p_expected: a.expectedRevision })
    }
  },
  announcement_publish: {
    schema: announcement,
    run: async (ctx, store, a) => {
      if (!storeImage(a.coverUrl, store, 'announcement-images')) throw new Failure(400, 'invalid_cover')
      const base = pwaOrigin(), host = new URL(base).hostname
      const environment = ['localhost','127.0.0.1'].includes(host) ? 'development' :
        host.endsWith('.vercel.app') ? 'preview' : 'production'
      return rpc(ctx, 'ndjc_publish_announcement_checked', { p_store: store, p_id: a.id || newId(),
        p_cover: a.coverUrl, p_variants: await coverVariants(ctx.token, store, a), p_body: a.body, p_expected: a.expectedRevision,
        p_origin: base, p_environment: environment })
    }
  },
  announcement_delete_drafts: {
    schema: z.object({ items: z.array(z.object({ id: uuid, revision: z.number().int().positive() }).strict()).min(1).max(100) }).strict(),
    run: (ctx, store, a) => rpc(ctx, 'ndjc_delete_announcement_drafts', { p_store: store, p_items: a.items })
  },
  store_profile_save: {
    schema: z.object({ expectedUpdatedAt: version.nullable(), changes: profileChanges }).strict(),
    run: async (ctx, store, a) => {
      const c = a.changes
      if (c.mapUrl && (!isStoreProfileWebUrl(c.mapUrl) || !c.address)) {
        const rows = await userRequest(ctx.token, 'store_profiles?' + scoped(store) + '&select=address&limit=1')
        if (!isStoreProfileWebUrl(c.mapUrl) || !(c.address || (rows as any[])[0]?.address))
          throw new Failure(400, 'invalid_map_url')
      }
      for (const field of ['logoUrl','coverUrl'])
        if (c[field] && !storeImage(c[field], store, 'store-images')) throw new Failure(400, 'invalid_store_image')
      if (c.contacts && new Set(c.contacts.map((v: any) => v.name + '\\0' + v.value)).size !== c.contacts.length)
        throw new Failure(400, 'duplicate_contact')
      if (c.services && new Set(c.services).size !== c.services.length) throw new Failure(400, 'duplicate_service')
      const rows = await userRequest(ctx.token, 'store_profiles?' + scoped(store) + '&select=*&limit=1')
      const old = (rows as Record<string, any>[])[0]
      if ((old?.updated_at ?? null) !== a.expectedUpdatedAt) throw new Failure(409, 'record_changed')
      const body: Record<string, unknown> = { updated_at: new Date().toISOString() }
      const names: Record<string, string> = { title: 'title', subtitle: 'subtitle', description: 'description',
        address: 'address', hours: 'hours', mapUrl: 'map_url', businessStatus: 'business_status',
        logoUrl: 'logo_url', coverUrl: 'cover_url', contacts: 'extra_contacts_json', services: 'services_json' }
      for (const [key, column] of Object.entries(names)) if (key in c) {
        body[column] = c[key]
        if (['title','subtitle','description','address','hours','business_status'].includes(column))
          body[column + '_i18n'] = { ...(old?.[column + '_i18n'] || {}), default: c[key] }
        if (column === 'logo_url') body.logo_image_variants = null
        if (column === 'cover_url') body.cover_image_variants = null
      }
      if (!old) return userRequest(ctx.token, 'store_profiles', 'POST', { ...body, store_id: store })
      const updated = await userRequest(ctx.token, 'store_profiles?' + scoped(store) +
        '&updated_at=' + eq(a.expectedUpdatedAt), 'PATCH', body)
      if (!Array.isArray(updated) || !updated.length) throw new Failure(409, 'record_changed')
      return updated
    }
  }
}
