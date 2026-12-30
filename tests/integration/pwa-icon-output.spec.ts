import { test, expect } from '@playwright/test'
import sharp from 'sharp'

test('安装页加载当前商户的普通和 Maskable 图标', async ({ page, request }) => {
  for (const [store, expected] of [['store_logo_a', [224, 48, 32]], ['store_logo_b', [32, 64, 224]]] as const) {
    await page.goto('/pwa/' + store, { waitUntil: 'domcontentloaded' })
    const manifestLink = page.locator('link[rel="manifest"]')
    await expect(manifestLink).toHaveAttribute('href', new RegExp('/pwa/' + store + '/manifest.webmanifest$'))
    const href = await manifestLink.getAttribute('href')
    const response = await request.get(href!)
    expect(response.ok()).toBeTruthy()
    const manifest = await response.json()
    expect(manifest.icons).toHaveLength(4)
    for (const icon of manifest.icons as { src: string; sizes: string; purpose: string }[]) {
      const size = Number(icon.sizes.split('x')[0])
      expect(icon.src).toContain('/pwa/' + store + '/')
      const natural = await page.evaluate(async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }, icon.src)
      expect(natural).toEqual([size, size])
      const imageResponse = await request.get(icon.src)
      expect(imageResponse.ok()).toBeTruthy()
      const bytes = await imageResponse.body()
      expect(bytes.length).toBeLessThan(size === 512 ? 150 * 1024 : 40 * 1024)
      const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const center = (Math.floor(size / 2) * info.width + Math.floor(size / 2)) * 4
      expect([...data.subarray(center, center + 3)]).toEqual([...expected])
      if (icon.purpose === 'maskable') expect([...data.subarray(0, 4)]).toEqual([255, 255, 255, 255])
      else expect(data[3]).toBe(0)
    }
  }
})

test('非法尺寸和不允许的来源不会输出图标', async ({ request }) => {
  expect((await request.get('/pwa/store_logo_a/maskable-icon/999')).status()).toBe(404)
  expect((await request.get('/pwa/store_logo_invalid/maskable-icon/512')).status()).toBe(404)
  expect((await request.get('/pwa/store_logo_invalid/rounded-icon/any-512')).status()).toBe(404)
  expect((await request.get('/pwa/store_logo_broken/maskable-icon/512')).status()).toBe(503)
})
