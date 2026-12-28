import { devices, expect } from '@playwright/test'
import { asksFor, expectGoodPage, takeUp, test } from './barn'
import { giveSubscription, inTime, turnOn } from './push'

test.use({ channel: 'chromium', userAgent: devices['Pixel 7'].userAgent, watches: true })

test('«Gården» says how the camera, the alerts and who is in stand, and asks once for each, also when it is taken up again', async ({ page, context, barn, browser }) => {
  test.setTimeout(90_000)
  const rows = page.locator('.lv-row')
  const say = (...words: string[]) => expect(rows).toHaveText(words.map((says, i) => ['Kameraet', 'Varsler', 'Hvem er med', 'Se en natt'][i] + says), inTime)
  await giveSubscription(context, barn, '/mine')
  await page.goto(`${barn.url}garden`)
  await say('Ikke koblet til', 'Av for denne telefonen', 'Du', 'Et tegnet eksempel')
  await expectGoodPage(page)
  await expect(page.getByRole('navigation').getByRole('link')).toHaveText(['Fjøset', 'Natta', 'Gården']) // and no tab for part two
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(4)

  const others = await browser.newContext()
  await barn.join(others.request, 'Kari')
  await barn.upload(page, '#345')
  await turnOn(page, barn)
  const asked = asksFor(page, '/_serverFn/')
  await page.goto(`${barn.url}garden`)
  await say('Sender', 'På for denne telefonen', 'Du og Kari', 'Et tegnet eksempel')
  await page.waitForLoadState('networkidle')
  expect(asked.length, 'the receiver, who is in, and that the app still has the phone').toBe(3)
  asked.length = 0
  await takeUp(page)
  await page.waitForLoadState('networkidle')
  await say('Sender', 'På for denne telefonen', 'Du og Kari', 'Et tegnet eksempel')
  expect(asked.length, 'taken up again').toBe(2)
  await page.waitForTimeout(6_000)
  expect(asked.length, 'and nothing while it stays open').toBe(2)

  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.reload()
  await say('Får ikke kontakt med Lammevakt', 'På for denne telefonen', 'Alle som ser bildene', 'Et tegnet eksempel')
  await expectGoodPage(page)
  await others.close()
})
