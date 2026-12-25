import { test, expect } from '@playwright/test'
import { installBusinessFixture, signIn } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('profile refresh does not replace a draft typed while the request is pending', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  let intercepted = false
  await context.route('**/rest/v1/store_profiles*', async route => {
    if (route.request().method() === 'GET') {
      intercepted = true
      await hold
    }
    await route.fallback()
  })
  try {
    await page.getByRole('button', { name: /^Store settings/ }).click()
    const title = page.getByPlaceholder('Enter store title')
    await expect(title).toBeVisible()
    await expect.poll(() => intercepted).toBe(true)
    await title.fill('My unsaved title')
    fixture.data.store_profiles.find(row => row.store_id === fixtureStore)!.title = 'Remote title'
    const response = page.waitForResponse(r => r.url().includes('/rest/v1/store_profiles'))
    release()
    await (await response).finished()
    await expect(title).toHaveValue('My unsaved title')
  } finally {
    release()
  }
})
