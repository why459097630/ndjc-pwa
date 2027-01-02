import { z } from 'zod'
import { Failure } from '../booking-payments/runtime'
import { authorizeStore, userRequest } from './security'
import { paymentAction } from './payment-bridge'
import { eq, scoped, uuid, rpc, type Context } from './operations'

const records = {
  bookings: ['appointment_requests','id,customer_name,customer_contact,service_title,preferred_date,preferred_time,status,cancelled_by,employee_id,updated_at','preferred_date.desc,preferred_time.desc,id'],
  booking_deposits: ['booking_deposit_payments','',''],
  employees: ['store_employees','id,name,active,is_archived,service_ids,weekly_schedule,date_exceptions,updated_at','name.asc,id'],
  items: ['dishes','id,name,description,category_id,price,discount_price,recommended,sold_out,hidden,image_url,image_variants,tags,external_link,booking_duration_minutes,booking_deposit_required,booking_deposit_mode,booking_deposit_value,updated_at','name.asc,id'],
  item_images: ['dish_images','dish_id,image_url,sort_order','sort_order.asc,dish_id'],
  categories: ['categories','id,name,name_i18n,sort_order','sort_order.asc,id'],
  announcements: ['announcements','id,cover_url,cover_image_variants,body,status,revision,updated_at','updated_at.desc,id'],
  conversations: ['chat_thread_summaries','conversation_id,client_id,customer_seq,display_name,last_preview,last_message_at,unread_count','last_message_at.desc,conversation_id'],
  messages: ['chat_messages','id,conversation_id,client_id,sender_role,role,direction,body,text,time_ms,read_at','time_ms.desc,id'],
  profile: ['store_profiles','store_id,title,subtitle,description,address,hours,map_url,cover_url,logo_url,business_status,extra_contacts_json,services_json,updated_at','store_id'],
  booking_settings: ['appointment_settings','store_id,enabled,booking_window_days,available_start_time,available_end_time,break_start_time,break_end_time,slot_interval_minutes,closed_days,minimum_notice,default_duration_minutes,store_time_zone,employee_booking_enabled,reminder_mode,updated_at','store_id'],
  deposit_settings: ['booking_deposit_settings','store_id,enabled,currency,cancel_notice_hours,default_mode,default_value,updated_at','store_id']
} as const
export const recordKinds = Object.keys(records) as [keyof typeof records, ...(keyof typeof records)[]]
export const recordInput = z.object({ storeId: z.string(), kind: z.enum(recordKinds),
  limit: z.number().int().min(1).max(100).default(25), offset: z.number().int().min(0).max(100000).default(0),
  id: z.string().min(1).max(150).optional(), conversationId: z.string().min(1).max(150).optional()
}).strict()
export async function readRecords(ctx: Context, input: z.infer<typeof recordInput>) {
  await authorizeStore(ctx.token, input.storeId, false)
  if (input.kind === 'booking_deposits') {
    if (!input.id || !uuid.safeParse(input.id).success) throw new Failure(400, 'booking_required')
    return rpc(ctx, 'ndjc_booking_deposit_summary_v2', { p_store_id: input.storeId, p_ids: [input.id] })
  }
  if (input.kind === 'deposit_settings') {
    const snapshot = await paymentAction(ctx, input.storeId, 'deposit_snapshot') as { settings?: unknown }
    return snapshot.settings ? [snapshot.settings] : []
  }
  const [table, fields, order] = records[input.kind]
  if (input.kind === 'item_images' && !input.id) throw new Failure(400, 'item_required')
  if (input.kind === 'messages' && !input.conversationId) throw new Failure(400, 'conversation_required')
  if (input.id && ['profile','booking_settings','deposit_settings'].includes(input.kind)) throw new Failure(400, 'invalid_filter')
  const query = [scoped(input.storeId), 'select=' + fields, 'order=' + order, 'limit=' + input.limit,
    'offset=' + input.offset, input.id ? (input.kind === 'conversations' ? 'conversation_id=' : input.kind === 'item_images' ? 'dish_id=' : 'id=') + eq(input.id) : '',
    input.kind === 'messages' ? 'conversation_id=' + eq(input.conversationId!) : ''].filter(Boolean).join('&')
  return userRequest(ctx.token, table + '?' + query)
}
