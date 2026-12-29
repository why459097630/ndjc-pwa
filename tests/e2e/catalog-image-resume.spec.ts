import { test, expect } from '@playwright/test'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('商品详情恢复时保留图片，续签失败不清空已显示图片', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const path = fixtureStore + '/items/resume.jpg'
  fixture.data.dishes.find(row => row.id === 'dish-hair')!.image_url =
    fixtureOrigin + '/storage/v1/object/public/dish-images/' + path
  let signRequests = 0
  let fail = false
  let renew = false
  let renewImageRequested = false
  let releaseImage!: () => void
  const imageDelay = new Promise<void>(resolve => { releaseImage = resolve })
  await context.route('**/storage/v1/object/sign/dish-images', async route => {
    signRequests++
    if (fail) {
      await route.fulfill({ status: 503, json: { message: 'Temporary failure' } })
    } else if (renew) {
      const paths: string[] = route.request().postDataJSON().paths
      await route.fulfill({ json: paths.map(p => ({
        path: p, signedURL: '/object/sign/dish-images/' + p + '?token=renewed'
      })) })
    } else {
      await route.fallback()
    }
  })
  await context.route('**/storage/v1/object/sign/dish-images/**', async route => {
    if (!route.request().url().includes('token=renewed')) return route.fallback()
    renewImageRequested = true
    await imageDelay
    await route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByText('Test Haircut', { exact: true }).click()
  const hero = page.locator('.ndjc-apk-detail-hero-image img').first()
  await expect.poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const original = await hero.getAttribute('src')
  const initialRequests = signRequests
  const resume = () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  }
  await page.evaluate(resume)
  await page.waitForTimeout(400)
  expect(signRequests).toBe(initialRequests)
  await expect(hero).toHaveAttribute('src', original!)
  fail = true
  await page.evaluate(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 500_000
  })
  const failedResponse = page.waitForResponse(response =>
    response.url().includes('/storage/v1/object/sign/dish-images') && response.status() === 503)
  await page.evaluate(resume)
  await failedResponse
  await expect.poll(() => signRequests).toBeGreaterThan(initialRequests)
  await expect(hero).toHaveAttribute('src', original!)
  await expect.poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  fail = false
  renew = true
  await page.evaluate(resume)
  await expect.poll(() => renewImageRequested).toBe(true)
  const previousImage = page.locator('.ndjc-apk-detail-hero-image img').filter({ visible: true }).first()
  await expect(previousImage).toHaveAttribute('src', original!)
  await expect.poll(() => previousImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  releaseImage()
  await expect.poll(() => page.locator('.ndjc-apk-detail-hero-image img').evaluateAll(images =>
    images.some(img => (img as HTMLImageElement).src.includes('token=renewed') && (img as HTMLImageElement).naturalWidth > 0)
  )).toBe(true)
})
