import type { Locator } from '@playwright/test'

export async function openSelectOptions(trigger: Locator) {
  const combobox = trigger.and(trigger.page().getByRole('combobox'))
  if (await combobox.getAttribute('aria-expanded') !== 'true') await combobox.click()
  return trigger.page().getByRole('listbox')
}

export async function chooseSelectValue(trigger: Locator, value: string) {
  const list = await openSelectOptions(trigger)
  await list.locator('[role="option"][data-value=' + JSON.stringify(value) + ']').click()
}
