const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const sharp = require('sharp')

function loadTypeScript(path, resolve = require) {
  const source = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText
  const module = { exports: {} }
  new Function('require', 'module', 'exports', source)(resolve, module, module.exports)
  return module.exports
}

const urls = loadTypeScript('src/pwa/storePwaIconUrl.ts')
const images = loadTypeScript('src/pwa/storePwaIconImage.ts', name =>
  name === './storePwaIconUrl' ? urls : require(name))

test('rounded icons preserve transparent corners and maskable safe-area background', async () => {
  const input = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ff0000' } }).png().toBuffer()
  for (const variant of ['any-192', 'any-512', 'maskable-192', 'maskable-512']) {
    const output = await images.renderRoundedStoreIcon(input, variant, '#112233')
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const size = variant.endsWith('192') ? 192 : 512
    assert.equal(info.width, size); assert.equal(info.height, size)
    assert.deepEqual([...data.subarray(0, 4)], variant.startsWith('maskable') ? [17, 34, 51, 255] : [0, 0, 0, 0])
    const center = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4
    assert.deepEqual([...data.subarray(center, center + 4)], [255, 0, 0, 255])
  }
})

test('icon sources are restricted to configured public storage', () => {
  const previous = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.supabase.co'
  try {
    assert.equal(urls.isStoreIconSourceAllowed('https://example.supabase.co/storage/v1/object/public/icons/a.png'), true)
    assert.equal(urls.isStoreIconSourceAllowed('https://example.supabase.co.evil.test/storage/v1/object/public/a.png'), false)
    assert.equal(urls.isStoreIconSourceAllowed('http://127.0.0.1/private'), false)
    assert.equal(urls.isStoreIconSourceAllowed('https://example.supabase.co/auth/v1/user'), false)
    assert.equal(urls.isStoreIconSourceAllowed('/icons/icon-512.png'), true)
    assert.notEqual(urls.roundedStoreIconUrl('store', 'any-512', 'a', '#ffffff'),
      urls.roundedStoreIconUrl('store', 'any-512', 'b', '#ffffff'))
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
    else process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = previous
  }
})
