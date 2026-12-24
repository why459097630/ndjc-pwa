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

for (const direction of ['above', 'below'] as const) {
  test('滚动时下拉保持 ' + direction + ' 方向和 6px 间距', async ({ context, page }) => {
    await installBusinessFixture(context)
    await page.goto('/pwa/' + fixtureStore)
    await signIn(page)
    await page.getByRole('button', { name: /^Booking settings/ }).click()
    const field = page.getByRole('combobox', { name: 'Minimum notice' })
    await field.scrollIntoViewIfNeeded()
    await field.evaluate((element, fraction) => {
      let parent = element.parentElement
      while (parent && !(parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)))
        parent = parent.parentElement
      if (!parent) throw new Error('Missing scroll container')
      const bounds = parent.getBoundingClientRect()
      parent.scrollTop += element.getBoundingClientRect().top - (bounds.top + bounds.height * fraction)
    }, direction === 'above' ? 0.75 : 0.25)
    await field.click()
    const list = page.getByRole('listbox', { name: 'Minimum notice' })
    await expect(list).toBeVisible()
    const measure = () => field.evaluate(element => {
      const fieldRect = element.getBoundingClientRect()
      const popup = document.querySelector('[role="listbox"]')!.parentElement!.getBoundingClientRect()
      return popup.bottom <= fieldRect.top ? { direction: 'above', gap: fieldRect.top - popup.bottom }
        : { direction: 'below', gap: popup.top - fieldRect.bottom }
    })
    async function expectAnchor() {
      await expect.poll(measure).toMatchObject({ direction })
      await expect.poll(async () => Math.abs((await measure()).gap - 6)).toBeLessThan(1)
    }
    await expectAnchor()
    for (const delta of [30, -60, 30]) {
      await field.evaluate((element, amount) => {
        let parent = element.parentElement
        while (parent && !(parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)))
          parent = parent.parentElement
        if (parent) parent.scrollTop += amount
      }, delta)
      await expectAnchor()
    }
    await list.evaluate(element => { element.scrollTop = element.scrollHeight })
    await expectAnchor()
    await field.evaluate(element => {
      let parent = element.parentElement
      while (parent && !(parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)))
        parent = parent.parentElement
      if (!parent) throw new Error('Missing scroll container')
      const spacer = document.createElement('div')
      spacer.style.height = window.innerHeight + 'px'
      parent.appendChild(spacer)
      parent.scrollTop += element.getBoundingClientRect().bottom - parent.getBoundingClientRect().top + 40
    })
    await expect(list).toBeHidden()
  })
}
