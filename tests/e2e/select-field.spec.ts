import { test, expect } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

test('预约下拉使用统一弹层，支持键盘、取消和选择后保存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const field = page.getByRole('combobox', { name: 'Default service duration' })
  await field.click()
  const list = page.getByRole('listbox', { name: 'Default service duration' })
  await expect(list).toBeVisible()
  await expect(list.getByRole('option', { name: '30 min' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(field).toBeFocused()
  await field.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(field).toHaveAttribute('data-value', '120')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect.poll(() => fixture.data.appointment_settings[0]?.default_duration_minutes).toBe(120)
})

test('下拉弹层使用不透明圆角表面并允许页面滚动', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Booking settings/ }).click()
  const field = page.getByRole('combobox', { name: 'Minimum notice' })
  await field.scrollIntoViewIfNeeded()
  await field.click()
  const list = page.getByRole('listbox', { name: 'Minimum notice' })
  await expect(list).toBeVisible()
  const surface = await list.evaluate(element => {
    const style = getComputedStyle(element.parentElement!)
    return { background: style.backgroundColor, radius: parseFloat(style.borderTopRightRadius) }
  })
  expect(surface.background).toBe('rgb(255, 255, 255)')
  expect(surface.radius).toBeGreaterThan(0)
  const scrollPosition = () => field.evaluate(element => {
    let parent = element.parentElement
    while (parent && !(parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)))
      parent = parent.parentElement
    const rect = parent?.getBoundingClientRect()
    return { top: parent?.scrollTop ?? 0, max: parent ? parent.scrollHeight - parent.clientHeight : 0,
      x: (rect?.left ?? 0) + 3, y: (rect?.top ?? 0) + (rect?.height ?? 0) / 2 }
  })
  const before = await scrollPosition()
  expect(before.max).toBeGreaterThan(0)
  await page.mouse.move(before.x, before.y)
  await page.mouse.wheel(0, before.top > 100 ? -150 : 150)
  await expect.poll(async () => (await scrollPosition()).top).not.toBe(before.top)
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
})
