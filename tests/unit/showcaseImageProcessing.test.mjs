import test from 'node:test'
import assert from 'node:assert/strict'
import { imageTargetSize, MAX_IMAGE_PIXELS, rememberImageDraftSource, imageDraftSource } from '../../src/features/feature-showcase-web/view-model/showcaseImageProcessing.ts'

test('image sizes preserve aspect ratio and never upscale', () => {
  assert.deepEqual(imageTargetSize(4000, 3000, 1600), { width: 1600, height: 1200 })
  assert.deepEqual(imageTargetSize(200, 100, 400), { width: 200, height: 100 })
  assert.deepEqual(imageTargetSize(1, 1000, 32), { width: 1, height: 32 })
})
test('invalid and oversized dimensions are rejected', () => {
  assert.throws(() => imageTargetSize(0, 20, 100))
  assert.throws(() => imageTargetSize(Infinity, 20, 100))
  assert.throws(() => imageTargetSize(MAX_IMAGE_PIXELS + 1, 1, 100))
  assert.deepEqual(imageTargetSize(8000, 5000, 1600), { width: 1600, height: 1000 })
})
test('draft retains the original source during editing', () => {
  const source = new Blob(['original'], { type: 'image/png' })
  rememberImageDraftSource('preview', source)
  assert.equal(imageDraftSource('preview'), source)
  assert.equal(imageDraftSource('missing'), undefined)
})
