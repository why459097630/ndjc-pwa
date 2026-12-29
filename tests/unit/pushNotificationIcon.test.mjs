import test from 'node:test'
import assert from 'node:assert/strict'
import { loadStorePushNotificationIcon, selectPushNotificationIcon } from '../../supabase/functions/_shared/pushNotificationIcon.ts'

test('push icon uses the uploaded original and falls back to generated icons', () => {
  const profile = {
    source_icon_url: 'https://storage.example/original.png',
    notification_icon_url: 'https://storage.example/notification.png',
    icon_192_url: 'https://storage.example/192.png',
    icon_512_url: 'https://storage.example/512.png'
  }
  assert.equal(selectPushNotificationIcon(profile), profile.source_icon_url)
  assert.equal(selectPushNotificationIcon({ ...profile, source_icon_url: 'javascript:bad' }), profile.notification_icon_url)
  assert.equal(selectPushNotificationIcon({ icon_192_url: 'https://storage.example/192.png' }), 'https://storage.example/192.png')
  assert.equal(selectPushNotificationIcon(null), '')
})

test('push icon lookup is store scoped, cached and tolerates a failed lookup', async () => {
  const requests = []
  const fetcher = async (url, options) => {
    requests.push({ url: new URL(url), options })
    return Response.json([{ source_icon_url: 'https://storage.example/' + requests.length + '.png' }])
  }
  assert.equal(await loadStorePushNotificationIcon('store_one', 'https://project.example', 'secret', fetcher), 'https://storage.example/1.png')
  assert.equal(await loadStorePushNotificationIcon('store_one', 'https://project.example', 'secret', fetcher), 'https://storage.example/1.png')
  assert.equal(await loadStorePushNotificationIcon('store_two', 'https://project.example', 'secret', fetcher), 'https://storage.example/2.png')
  assert.equal(requests.length, 2)
  assert.equal(requests[0].url.searchParams.get('store_id'), 'eq.store_one')
  assert.equal(requests[0].options.headers.Authorization, 'Bearer secret')
  assert.equal(await loadStorePushNotificationIcon('store_three', 'https://project.example', 'secret', async () => { throw Error('offline') }), '')
  assert.equal(await loadStorePushNotificationIcon('bad,filter', 'https://project.example', 'secret', fetcher), '')
  assert.equal(requests.length, 2)
})
