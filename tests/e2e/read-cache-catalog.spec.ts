import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('merchant category cache renders before refresh and cloud replaces it', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Items/ }).click()
  await page.getByRole('button', { name: 'Care', exact: true }).click()
  await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()

  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/rpc/ndjc_admin_catalog_page', async route => {
    if (route.request().postDataJSON()?.p_category_name === 'Care') {
      intercepted = true
      await hold
    }
    await route.fallback()
  })
  try {
    const facial = fixture.data.dishes.find(dish => dish.name === 'Test Facial')
    expect(facial).toBeTruthy()
    facial!.name = 'Updated Facial'
    await page.getByRole('button', { name: 'Care', exact: true }).click()
    await expect.poll(() => intercepted).toBe(true)
    await expect(page.getByText('Test Facial', { exact: true })).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByText('Updated Facial', { exact: true })).toBeVisible()
  await expect(page.getByText('Test Facial', { exact: true })).toHaveCount(0)
})
