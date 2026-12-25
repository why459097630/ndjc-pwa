import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('Home catalog renders before announcements finish loading', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const release = f.holdNext('GET', '/rest/v1/announcements')
  try {
    await page.goto('/pwa/' + fixtureStore)
    await expect.poll(() => f.requests.some(r => r.path === '/rest/v1/announcements')).toBe(true)
    await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Showcase navigation' })).toBeVisible()
  } finally { release() }
})

test('Home retains catalog when the announcement section fails', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.failAlways('GET', '/rest/v1/announcements')
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Showcase navigation' })).toBeVisible()
})

test('Home catalog does not wait for category names and resolves them later', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const release = f.holdNext('GET', '/rest/v1/categories')
  try {
    await page.goto('/pwa/' + fixtureStore)
    await expect.poll(() => f.requests.some(r => r.path === '/rest/v1/categories')).toBe(true)
    await expect(page.getByText('Test Haircut', { exact: true }).first()).toBeVisible()
  } finally { release() }
  await expect(page.getByRole('button', { name: 'Hair', exact: true }).first()).toBeVisible()
})
