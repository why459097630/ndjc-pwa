import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeImageVariantMap, variantsForImageUrl, imageVariantUrls, parseImageVariantMap } from '../../src/features/feature-showcase-web/showcaseImageVariantMap.ts'

const variants = id => ({
  originalUrl: 'https://cdn.test/' + id + '.jpg',
  largeUrl: 'https://cdn.test/' + id + '.jpg',
  mediumUrl: 'https://cdn.test/' + id + '-m.jpg',
  thumbUrl: 'https://cdn.test/' + id + '-t.jpg',
  blurDataUrl: null
})
const image = id => ({ url: variants(id).largeUrl, variants: variants(id) })

test('multiple images retain their own sizes across reorder, removal and legacy reads', () => {
  const saved = mergeImageVariantMap([image('a'), image('b')], null)
  const reordered = mergeImageVariantMap([
    { url: image('b').url, variants: variants('b') },
    { url: image('a').url, variants: variants('a') }
  ], saved)
  assert.equal(reordered.mediumUrl, variants('b').mediumUrl)
  assert.equal(variantsForImageUrl(image('a').url, reordered).thumbUrl, variants('a').thumbUrl)
  assert.ok(imageVariantUrls(reordered).includes(variants('a').mediumUrl))
  const removed = mergeImageVariantMap([image('b')], reordered)
  assert.equal(removed.byUrl, undefined)
  assert.ok(!imageVariantUrls(removed).includes(variants('a').mediumUrl))
  assert.deepEqual(variantsForImageUrl(image('a').url, variants('a')), variants('a'))
})
test('invalid mappings are discarded', () => {
  assert.equal(parseImageVariantMap({ 'blob:local': variants('a'), 'https://cdn.test/b': { largeUrl: 'data:image/png,x' } }), undefined)
})
