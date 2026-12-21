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

const manifest = loadTypeScript('src/pwa/storePwaManifest.ts', name =>
  name === './storePwaIconUrl' ? urls : require(name))

test('page icons use the same rounded URLs as the manifest for public store images', async () => {
  const previousUrl = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
  const previousKey = process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY
  const previousFetch = global.fetch
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.supabase.co'
  process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY = 'test-key'
  let row = {
    store_id: 'store_000001',
    icon_192_url: 'https://example.supabase.co/storage/v1/object/public/icons/192.png',
    icon_512_url: 'https://example.supabase.co/storage/v1/object/public/icons/512.png',
    background_color: '#ffffff'
  }
  global.fetch = async () => ({ ok: true, json: async () => [row] })
  try {
    const page = await manifest.resolveStorePwaPageMetadata(row.store_id)
    const app = await manifest.buildStorePwaManifest(row.store_id)
    assert.equal(page.icons.icon[0].url, app.icons[0].src)
    assert.equal(page.icons.icon[1].url, app.icons[1].src)
    assert.match(page.icons.icon[0].url, /\/rounded-icon\/any-192\?v=/)
    row = { ...row, icon_192_url: '/legacy-192.png', icon_512_url: '/legacy-512.png' }
    const legacy = await manifest.resolveStorePwaPageMetadata(row.store_id)
    assert.equal(legacy.icons.icon[0].url, '/legacy-192.png')
    assert.equal(legacy.icons.icon[1].url, '/legacy-512.png')
  } finally {
    global.fetch = previousFetch
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL
    else process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = previousUrl
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY
    else process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_PUBLISHABLE_KEY = previousKey
  }
})
