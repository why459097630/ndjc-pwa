import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasOnlyRemoteStoreProfileImages, isStoreProfileWebUrl, storeProfileImageUrls, storeProfileMapUrl } from '../../src/features/feature-showcase-web/storeProfile/showcaseStoreProfileDomain'

test('profile map links require a real web URL and addresses use map search', () => {
  for (const value of ['https://', 'javascript:alert(1)', 'blob:https://host/id', '/relative', 'https://user:pass@host'])
    assert.equal(isStoreProfileWebUrl(value), false)
  assert.equal(storeProfileMapUrl('25 Main Street', ''), 'https://www.google.com/maps/search/?api=1&query=25%20Main%20Street')
  assert.equal(storeProfileMapUrl('Street', 'https://maps.example.com/a'), 'https://maps.example.com/a')
})

test('profile image references include variants and reject local addresses', () => {
  const variants = { originalUrl: 'https://host/a', largeUrl: 'https://host/b', mediumUrl: null, thumbUrl: null, blurDataUrl: null }
  assert.deepEqual(storeProfileImageUrls('https://host/a', 'https://host/c\nhttps://host/c', variants),
    ['https://host/a', 'https://host/c', 'https://host/b'])
  assert.equal(hasOnlyRemoteStoreProfileImages('blob:https://host/id', ''), false)
  assert.equal(hasOnlyRemoteStoreProfileImages('', 'data:image/png;base64,AA'), false)
  assert.equal(hasOnlyRemoteStoreProfileImages('', '', variants), true)
})
