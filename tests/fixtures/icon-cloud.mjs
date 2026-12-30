import http from 'node:http'
import sharp from 'sharp'

const base = 'http://127.0.0.1:3103'
const colors = { store_logo_a: '#e03020', store_logo_b: '#2040e0' }
const images = Object.fromEntries(await Promise.all(Object.entries(colors).map(async ([id, background]) =>
  [id, await sharp({ create: { width: 512, height: 512, channels: 3, background } }).png().toBuffer()])))

http.createServer((request, response) => {
  const url = new URL(request.url, base)
  if (url.pathname === '/rest/v1/store_pwa_profiles') {
    const id = (url.searchParams.get('store_id') || '').replace(/^eq\./, '')
    const known = Object.hasOwn(colors, id) || id === 'store_logo_invalid' || id === 'store_logo_broken'
    const source = id === 'store_logo_invalid' ? base + '/private/icon.png'
      : base + '/storage/v1/object/public/store-images/' + id + '/pwa-icon-512.png'
    response.writeHead(200, { 'content-type': 'application/json' })
    return response.end(JSON.stringify(known ? [{ store_id: id, app_name: id, icon_512_url: source,
      icon_192_url: source, background_color: '#ffffff' }] : []))
  }
  const match = url.pathname.match(/^\/storage\/v1\/object\/public\/store-images\/(store_logo_[ab])\/pwa-icon-512\.png$/)
  if (match) {
    response.writeHead(200, { 'content-type': 'image/png' })
    return response.end(images[match[1]])
  }
  response.writeHead(404)
  response.end()
}).listen(3103, '127.0.0.1')
