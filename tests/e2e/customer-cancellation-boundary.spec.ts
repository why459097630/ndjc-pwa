import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('@MYBOOK-03 服务开始前可取消，开始后隐藏操作，确认期间过期不提交', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  // Keep both bookings on the same UTC day, even when the test runs at midnight.
  const realNow = Date.now()
  const dayMs = 86400000
  const withinDay = realNow % dayMs
  const now = realNow + (withinDay < 180000 ? 180000 - withinDay :
    withinDay > dayMs - 180000 ? dayMs - 180000 - withinDay : 0)
  const makeBooking = (id: string, start: number) => {
    const iso = new Date(start).toISOString()
    const end = new Date(start + 1800000).toISOString()
    return { id, store_id: fixtureStore, client_id: defaultGuestId, source_dish_id: 'dish-hair',
      service_title: 'Test Haircut', customer_name: id, customer_contact: 'guest@example.test',
      preferred_date: iso.slice(0, 10), preferred_time: iso.slice(11, 16),
      booking_start_local: iso.slice(0, 19), booking_end_local: end.slice(0, 19),
      booking_time_zone: 'UTC', status: 'confirmed', created_at: iso, updated_at: iso }
  }
  fixture.data.appointment_requests.push(makeBooking('Started booking', now - 60000),
    makeBooking('Upcoming booking', now + 60000))
  await page.clock.install({ time: new Date(now) })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
  const list = page.locator('.ndjc-bookings-list-items')
  await expect(list.getByText('Test Haircut', { exact: true })).toHaveCount(2)
  await list.getByText('Test Haircut', { exact: true }).first().click()
  await expect(page.getByRole('checkbox', { name: 'Cancel this booking' })).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Booking details' })).toHaveCount(0)
  await list.getByText('Test Haircut', { exact: true }).last().click()
  const cancelChoice = page.getByRole('checkbox', { name: 'Cancel this booking' })
  const submit = page.getByRole('button', { name: 'Submit change' })
  await expect(cancelChoice).toHaveAttribute('aria-checked', 'false')
  await expect(submit).toBeDisabled()
  await page.getByText('Cancel this booking', { exact: true }).click()
  await expect(cancelChoice).toHaveAttribute('aria-checked', 'true')
  await expect(submit).toBeEnabled()
  await cancelChoice.click()
  await expect(submit).toBeDisabled()
  await cancelChoice.click()
  await page.getByRole('button', { name: 'Submit change' }).click()
  await expect(page.getByRole('dialog').filter({ hasText: 'Confirm cancellation' })).toBeVisible()
  await page.clock.fastForward(61000)
  await page.getByRole('dialog').filter({ hasText: 'Confirm cancellation' }).getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByRole('dialog').filter({ hasText: 'Confirm cancellation' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Cancel this booking' })).toHaveCount(0)
  expect(fixture.data.appointment_requests.map(row => row.status)).toEqual(['confirmed', 'confirmed'])
  expect(fixture.requests.filter(r => r.method === 'PATCH' && r.path === '/rest/v1/appointment_requests')).toHaveLength(0)
})
