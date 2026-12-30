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

test('rounded icons preserve transparent corners and full-size artwork', async () => {
  const input = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ff0000' } }).png().toBuffer()
  for (const variant of ['any-192', 'any-512']) {
    const output = await images.renderRoundedStoreIcon(input, variant)
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const size = variant.endsWith('192') ? 192 : 512
    assert.equal(info.width, size); assert.equal(info.height, size)
    assert.deepEqual([...data.subarray(0, 4)], [0, 0, 0, 0])
    const center = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4
    assert.deepEqual([...data.subarray(center, center + 4)], [255, 0, 0, 255])
  }
})

test('maskable icons keep artwork in the safe circle with an opaque background', async () => {
  const input = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ff0000' } }).png().toBuffer()
  for (const size of [192, 512]) {
    const output = await images.renderMaskableStoreIcon(input, size, '#123456')
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    assert.equal(info.width, size); assert.equal(info.height, size)
    assert.deepEqual([...data.subarray(0, 4)], [18, 52, 86, 255])
    const center = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4
    assert.deepEqual([...data.subarray(center, center + 4)], [255, 0, 0, 255])
    const edge = (Math.floor(size * 0.15) * size + Math.floor(size * 0.15)) * 4
    assert.deepEqual([...data.subarray(edge, edge + 4)], [18, 52, 86, 255])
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

test('manifest uses versioned rounded and maskable icons for allowed sources', async () => {
  const manifest = loadTypeScript('src/pwa/storePwaManifest.ts', name =>
    name === './storePwaIconUrl' ? urls : require(name))
  const oldUrl = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
  const oldKey = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY
  const oldFetch = global.fetch
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.supabase.co'
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY = 'test-key'
  const mask192 = 'https://example.supabase.co/storage/v1/object/public/icons/mask192.png'
  const mask512 = 'https://example.supabase.co/storage/v1/object/public/icons/mask512.png'
  global.fetch = async () => ({ ok: true, json: async () => [{
    store_id: 'store_000001',
    icon_512_url: 'https://example.supabase.co/storage/v1/object/public/icons/original.png',
    maskable_192_url: mask192,
    maskable_512_url: mask512
  }] })
  try {
    const { icons, launch_handler } = await manifest.buildStorePwaManifest('store_000001')
    assert.equal(launch_handler.client_mode, 'focus-existing')
    assert.match(icons[0].src, /rounded-icon\/any-192\?v=/)
    assert.match(icons[1].src, /rounded-icon\/any-512\?v=/)
    assert.match(icons[2].src, /store_000001\/maskable-icon\/192\?v=/)
    assert.match(icons[3].src, /store_000001\/maskable-icon\/512\?v=/)
    assert.equal(icons[2].purpose, 'maskable')
    assert.equal(icons[3].purpose, 'maskable')
  } finally {
    global.fetch = oldFetch
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
    else process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = oldUrl
    if (oldKey === undefined) delete process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY
    else process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY = oldKey
  }
})
