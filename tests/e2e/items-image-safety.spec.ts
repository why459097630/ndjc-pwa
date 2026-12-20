import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore, fixtureOrigin } from './cloud-fixture'

test('Hidden item editing reads all images with merchant authorization', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const images = [1, 2].map(i => fixtureOrigin + '/storage/v1/object/public/dish-images/' + fixtureStore + '/hidden-' + i + '.jpg')
  Object.assign(f.data.dishes.find(r => r.id === 'dish-hidden')!, { image_url: images[0] })
  f.data.dish_images.push(...images.map((image_url, i) => ({ id: 'hidden-image-' + i, store_id: fixtureStore,
    dish_id: 'dish-hidden', image_url, sort_order: i + 1 })))
  await context.route('**/rest/v1/dish_images?**', async route => {
    const auth = route.request().headers()['authorization'] || ''
    if (auth.includes('ndjc-test-anon')) {
      return route.fulfill({ status: 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' }, body: '[]' })
    }
    await route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: /Hidden Service/ }).first().click()
  await expect(page.locator('.ndjc-editable-image-grid-item')).toHaveCount(2)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => f.data.dish_images.filter(r => r.dish_id === 'dish-hidden').length).toBe(2)
})

test('Image read failure preserves the list and prevents incomplete editing', async ({ context, page }) => {
  await installBusinessFixture(context)
  await context.route('**/rest/v1/dish_images?**', async route => {
    if (!(route.request().headers()['authorization'] || '').includes('ndjc-test-anon'))
      return route.fulfill({ status: 503, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' }, body: '{"message":"Unavailable"}' })
    await route.fallback()
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await expect(page.getByText('Unable to load item images. Please retry.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Hidden Service/ })).toHaveCount(0)
})

test('Deleting an item requests cleanup without removing a shared image', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const url = fixtureOrigin + '/storage/v1/object/public/dish-images/' + fixtureStore + '/shared.jpg'
  Object.assign(f.data.dishes.find(r => r.id === 'dish-hair')!, { image_url: url })
  f.data.dish_images.push({ id: 'shared-image', store_id: fixtureStore, dish_id: 'dish-hair', image_url: url })
  // Storage returns no removed objects when the reference policy protects a shared image.
  let cleanup: unknown = null
  await context.route('**/storage/v1/object/dish-images', async route => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    cleanup = route.request().postDataJSON()
    await route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' }, body: '[]' })
  })
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.locator('article').filter({ hasText: 'Test Haircut' }).getByRole('button', { name: 'Select' }).click()
  await page.getByRole('button', { name: 'Delete 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => f.data.dishes.some(r => r.id === 'dish-hair')).toBe(false)
  await expect.poll(() => cleanup).toEqual({ prefixes: [fixtureStore + '/shared.jpg'] })
})
