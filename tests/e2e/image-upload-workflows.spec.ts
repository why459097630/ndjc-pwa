import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function photos(page: Page) {
  const images = await page.evaluate(() => ['#e53935', '#1565c0'].map(color => {
    const canvas = document.createElement('canvas')
    canvas.width = 1800
    canvas.height = 1100
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1200, 800)
    return canvas.toDataURL('image/png').split(',')[1]
  }))
  return images.map((image, index) => ({
    name: 'photo-' + index + '.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64')
  }))
}

test('商品多图保存保留各自尺寸，重开后展示正确', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Add Item/ }).click()
  await page.getByPlaceholder('Item name').fill('Image gallery service')
  await page.getByPlaceholder('0', { exact: true }).fill('55')
  await page.getByPlaceholder('Description', { exact: true }).fill('Gallery')
  await page.getByRole('button', { name: 'Hair', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles(await photos(page))
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect.poll(() => f.data.dishes.find(r => r.name === 'Image gallery service')).toBeTruthy()
  const dish = f.data.dishes.find(r => r.name === 'Image gallery service')!
  const variants = dish.image_variants as { byUrl: Record<string, { mediumUrl: string; thumbUrl: string }> }
  expect(Object.keys(variants.byUrl)).toHaveLength(2)
  const uploads = f.requests.filter(r => r.path.includes('/dish-images/') && r.media)
  expect(uploads).toHaveLength(8)
  expect(uploads.every(r => r.media?.contentType === 'image/jpeg' && r.media.size > 0)).toBe(true)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Image gallery service', { exact: true }).click()
  await expect(page.locator('.ndjc-apk-detail-image-button')).toHaveCount(2)
  const displayed = await page.locator('.ndjc-apk-detail-image-button img').evaluateAll(imgs => imgs.map(i => i.getAttribute('src')))
  expect(new Set(displayed).size).toBe(2)
  expect(displayed).toEqual(Object.values(variants.byUrl).map(v => (v as { largeUrl?: string }).largeUrl))
})

test('Logo 保留 PNG，商家多张封面保存各自尺寸', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  const files = await photos(page)
  await page.locator('input[type=file]').first().setInputFiles(files[0])
  await page.locator('input[type=file]').nth(1).setInputFiles(files)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => (f.data.store_profiles.find(r => r.store_id === fixtureStore)?.cover_image_variants as
    { byUrl?: object } | undefined)?.byUrl).toBeTruthy()
  const row = f.data.store_profiles.find(r => r.store_id === fixtureStore)!
  expect(Object.keys((row.cover_image_variants as { byUrl: object }).byUrl)).toHaveLength(2)
  const uploads = f.requests.filter(r => r.path.includes('/store-images/') && r.media)
  expect(uploads.filter(r => r.path.includes('/logo/')).every(r => r.media?.contentType === 'image/png')).toBe(true)
  expect(uploads.filter(r => r.path.includes('/cover/')).every(r => r.media?.contentType === 'image/jpeg')).toBe(true)
  expect(uploads.filter(r => r.path.includes('/logo/'))).toHaveLength(4)
  expect(uploads.filter(r => r.path.includes('/cover/'))).toHaveLength(8)
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await expect(page.getByAltText(/^Cover /)).toHaveCount(2)
  const covers = (row.cover_image_variants as { byUrl: Record<string, { mediumUrl: string }> }).byUrl
  await expect.poll(() => page.getByAltText(/^Cover /).evaluateAll(imgs => imgs.map(img => img.getAttribute('src'))))
    .toEqual(Object.values(covers).map(v => v.mediumUrl))
})

test('公告拒绝非图片并可重新选择有效图片', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') })
  await expect(page.getByText(/Only JPG, PNG, or WebP/).first()).toBeVisible()
  expect(f.requests.filter(r => r.media)).toHaveLength(0)
  await page.locator('input[type=file]').setInputFiles({
    name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(12 * 1024 * 1024 + 1)
  })
  await expect(page.getByText(/Image is too large/).first()).toBeVisible()
  expect(f.requests.filter(r => r.media)).toHaveLength(0)
  await page.locator('input[type=file]').setInputFiles((await photos(page))[0])
  await page.getByPlaceholder('Write details').fill('Image test announcement')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => f.data.announcements.some(r => r.body === 'Image test announcement')).toBeTruthy()
  expect(f.requests.filter(r => r.path.includes('/announcement-images/') && r.media)).toHaveLength(4)
})
