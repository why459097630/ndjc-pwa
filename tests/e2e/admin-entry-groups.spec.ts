import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('Admin groups related entries without removing existing actions', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)

  const groups = [
    ['action', 'Quick action', ['Add Item']],
    ['catalog', 'Catalog', ['Items', 'Categories']],
    ['bookings', 'Bookings', ['Appointments', 'Booking settings', 'Employees']],
    ['communication', 'Communication', ['Messages', 'Announcements']],
    ['store', 'Store', ['Store settings', 'Payment settings']],
    ['account', 'Account', ['Password', 'Sign out']]
  ] as const

  for (const [key, title, entries] of groups) {
    const group = page.locator('.ndjc-apk-admin-' + key + '-group')
    await expect(group.getByText(title, { exact: true })).toBeVisible()
    const buttons = group.getByRole('button')
    await expect(buttons).toHaveCount(entries.length)
    for (let index = 0; index < entries.length; index++) {
      await expect(buttons.nth(index)).toContainText(entries[index])
    }
  }

  const bookings = page.locator('.ndjc-apk-admin-bookings-group')
  const store = page.locator('.ndjc-apk-admin-store-group')
  const bookingIcon = bookings.getByRole('button', { name: /Booking settings/ }).locator('svg')
  const paymentIcon = store.getByRole('button', { name: /Payment settings/ }).locator('svg')
  await expect(bookingIcon).toBeVisible()
  await expect(paymentIcon).toBeVisible()
  expect(await bookingIcon.innerHTML()).not.toBe(await paymentIcon.innerHTML())

  await bookings.getByRole('button', { name: /Appointments/ }).click()
  await expect(page.getByRole('heading', { name: 'Appointments', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(bookings).toBeVisible()
})
