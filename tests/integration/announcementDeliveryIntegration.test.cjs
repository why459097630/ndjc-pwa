const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

test('announcement publish queues isolated recipients and worker completes success retry and dead paths @EDITNEWS-04', async () => {
  const db = new PGlite()
  const user = '22222222-2222-4222-8222-222222222222'
  const store = 'store-a'
  const announcement = '11111111-1111-4111-8111-111111111111'
  const origin = 'https://preview.vercel.app'
  const environment = 'preview'
  const secret = 'a'.repeat(72)
  const token = endpoint => 'webpush:' + JSON.stringify({ endpoint, keys: { p256dh: 'key', auth: 'auth' } })
  const validToken = token('https://fcm.googleapis.com/fcm/send/valid')
  const retryToken = token('https://fcm.googleapis.com/fcm/send/retry')
  const expiredToken = token('https://fcm.googleapis.com/fcm/send/expired')
  const invalidToken = 'webpush:invalid'
  const devices = new Map()
  const sendAttempts = new Map()
  const sends = []
  const deleted = []

  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema ndjc_private;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('test.user', true), '')::uuid $$;
      create function public.can_manage_store(s text) returns boolean language sql stable as $$
        select auth.uid() is not null and s = 'store-a' $$;
      create function public.can_write_store(s text) returns boolean language sql stable as $$
        select s = 'store-a' $$;
      create table public.announcements (
        id uuid primary key default gen_random_uuid(), store_id text not null, cover_url text,
        cover_image_variants jsonb, title text, title_i18n jsonb not null default '{}',
        body text, body_i18n jsonb not null default '{}', status text,
        updated_at timestamptz, created_at timestamptz default now(), view_count integer default 0);
      create table public.push_devices (
        id uuid primary key default gen_random_uuid(), store_id text, audience text, token text,
        app_environment text, app_origin text, last_seen_at timestamptz);
    `)

    const migrations = 'supabase/migrations'
    const delivery = fs.readdirSync(migrations).find(name => name.endsWith('_announcement_push_delivery.sql'))
    let deliverySql = fs.readFileSync(path.join(migrations, delivery), 'utf8')
    deliverySql = deliverySql.replace(/select cron\.schedule\('ndjc_announcement_push'[^\n]*\);/, '')
    await db.exec(deliverySql)
    for (const suffix of ['_announcement_push_scope_guard.sql', '_announcement_write_conflicts.sql']) {
      const migration = fs.readdirSync(migrations).find(name => name.endsWith(suffix))
      await db.exec(fs.readFileSync(path.join(migrations, migration), 'utf8'))
    }
    await db.query('update ndjc_private.announcement_push_config set secret=$1 where singleton', [secret])

    for (const [name, value] of [
      ['valid', validToken], ['retry', retryToken], ['expired', expiredToken], ['invalid', invalidToken],
      ['other-origin', token('https://fcm.googleapis.com/fcm/send/other-origin')],
      ['wrong-environment', token('https://fcm.googleapis.com/fcm/send/production')],
      ['other-store', token('https://fcm.googleapis.com/fcm/send/other-store')],
      ['other-audience', token('https://fcm.googleapis.com/fcm/send/chat')]
    ]) {
      const deviceStore = name === 'other-store' ? 'store-b' : store
      const audience = name === 'other-audience' ? 'chat_client' : 'announcement_subscriber'
      const deviceEnvironment = name === 'wrong-environment' ? 'production' : environment
      const deviceOrigin = name === 'other-origin' ? 'https://other.vercel.app' : origin
      const row = (await db.query(`insert into public.push_devices(store_id,audience,token,app_environment,app_origin)
        values ($1,$2,$3,$4,$5) returning id`, [deviceStore,audience,value,deviceEnvironment,deviceOrigin])).rows[0]
      devices.set(name, row.id)
    }

    await db.exec("select set_config('test.user','" + user + "',false)")
    const publish = () => db.query(`select public.ndjc_publish_announcement(
      $1,$2,'https://example.test/cover','{}'::jsonb,'preview release',$3,$4) as result`,
      [store, announcement, origin, environment])
    const first = (await publish()).rows[0].result
    assert.equal(first.total, 4)
    const replay = (await publish()).rows[0].result
    assert.equal(replay.event_id, first.event_id)
    assert.equal(replay.total, first.total)
    assert.equal((await db.query('select count(*)::int as n from ndjc_private.announcement_push_events')).rows[0].n, 1)
    assert.equal((await db.query('select count(*)::int as n from ndjc_private.announcement_push_deliveries')).rows[0].n, 4)

    const { isAllowedAnnouncementPushToken } =
      await import('../../supabase/functions/_shared/announcementPushEndpoint.ts')
    const workerSource = fs.readFileSync('supabase/functions/announcement_push_worker/index.ts', 'utf8')
    const compiled = ts.transpileModule(workerSource, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    }).outputText
    const client = {
      async rpc(name, args) {
        try {
          if (name === 'ndjc_claim_announcement_push') {
            return { data: (await db.query('select * from public.ndjc_claim_announcement_push($1)', [args.p_secret])).rows, error: null }
          }
          if (name === 'ndjc_get_announcement_push') {
            return { data: (await db.query('select * from public.ndjc_get_announcement_push($1,$2)',
              [args.p_id,args.p_lease])).rows, error: null }
          }
          if (name === 'ndjc_finish_announcement_push') {
            await db.query('select public.ndjc_finish_announcement_push($1,$2,$3,$4)',
              [args.p_id,args.p_lease,args.p_result,args.p_status])
            return { data: null, error: null }
          }
          throw new Error('Unexpected RPC ' + name)
        } catch (error) {
          return { data: null, error: { message: String(error) } }
        }
      },
      from(table) {
        assert.equal(table, 'push_devices')
        const filters = []
        const chain = {
          delete() { return chain },
          eq(key, value) { filters.push([key,value]); return chain },
          then(resolve, reject) {
            const where = filters.map(([key], index) => `${key}=$${index + 1}`).join(' and ')
            const values = filters.map(([,value]) => value)
            return db.query(`delete from public.push_devices where ${where}`, values)
              .then(result => { deleted.push(filters); return { data: result.rows, error: null } })
              .then(resolve, reject)
          }
        }
        return chain
      }
    }
    let handler
    const { pushDeliveryOutcome } = await import('../../supabase/functions/_shared/pushDeliveryPolicy.ts')
    const modules = {
      'npm:@supabase/supabase-js@2': { createClient: () => client },
      '../_shared/announcementPushEndpoint.ts': { isAllowedAnnouncementPushToken },
      '../_shared/pushDeliveryPolicy.ts': { pushDeliveryOutcome },
      '../_shared/webPush.ts': { sendToPushDevice: async (...args) => {
        const pushToken = args[0]
        sends.push(args)
        const attempt = (sendAttempts.get(pushToken) || 0) + 1
        sendAttempts.set(pushToken, attempt)
        if (pushToken === expiredToken) return { ok: false, status: 410 }
        if (pushToken === retryToken && attempt === 1) return { ok: false, status: 503 }
        return { ok: true, status: 201 }
      } }
    }
    new Function('require','exports','Deno',compiled)(
      name => { if (!(name in modules)) throw new Error(name); return modules[name] }, {},
      { serve: fn => { handler = fn }, env: { get: () => 'configured' } })
    const request = () => new Request('https://example.test', {
      method: 'POST', headers: { 'x-ndjc-announcement-secret': secret }
    })

    const firstRun = await (await handler(request())).json()
    assert.deepEqual(firstRun, { claimed: 4, sent: 1 })
    assert.equal(sends.length, 3)
    assert.equal(deleted.length, 1)
    const state = async name => (await db.query(
      'select state from ndjc_private.announcement_push_deliveries where device_id=$1', [devices.get(name)])).rows[0]?.state
    assert.equal(await state('valid'), 'sent')
    assert.equal(await state('retry'), 'pending')
    assert.equal(await state('expired'), 'dead')
    assert.equal(await state('invalid'), 'dead')
    assert.equal((await db.query('select count(*)::int as n from public.push_devices where id=$1', [devices.get('expired')])).rows[0].n, 0)

    await db.query("update ndjc_private.announcement_push_deliveries set next_attempt_at=now()-interval '1 second' where device_id=$1", [devices.get('retry')])
    const secondRun = await (await handler(request())).json()
    assert.deepEqual(secondRun, { claimed: 1, sent: 1 })
    assert.equal(await state('retry'), 'sent')
    assert.equal(sendAttempts.get(retryToken), 2)
    assert.equal((await db.query("select count(*)::int as n from ndjc_private.announcement_push_deliveries where state='sent'")).rows[0].n, 2)
  } finally {
    await db.close()
  }
})
