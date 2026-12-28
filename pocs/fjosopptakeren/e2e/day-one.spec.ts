import { join } from 'node:path'
import { devices, expect, type Page } from '@playwright/test'
import { expectGoodPage, test } from './barn'
import { deliver, giveSubscription, onPhone, tapAlert } from './phone'

// The headless shell always says no to notifications.
test.use({ letIn: false, watches: true, channel: 'chromium', userAgent: devices['Pixel 7'].userAgent })

const SHOTS = process.env.SHOTS
const inTime = { timeout: 12_000 }

test('day one, in one run: in with an invitation, alerts on, a mark, one blind alert that opens «Fjøset», and one when the pictures are back', async ({ page, context, barn }) => {
  test.setTimeout(120_000)
  const phone = await giveSubscription(context, barn, '/mine')
  let shots = 0
  const look = async (page: Page, name: string) => {
    await expectGoodPage(page)
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `dag-${++shots}-${name}.png`) })
  }

  // In, without a code.
  await page.goto(await barn.invite())
  await page.getByLabel('Hva heter du?').fill('Ola')
  await look(page, 'velkommen')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expect(page.getByRole('heading', { name: 'Kameraet er ikke koblet til.' })).toBeVisible()
  await barn.upload(page, '#345', 720)
  const newest = page.getByRole('img', { name: /^Siste bilde fra fjøset, \d\d:\d\d$/ })
  await expect(newest).toBeVisible(inTime)
  await expect(page.getByText(/^\d+ sek siden siste bilde$/)).toBeVisible()
  await expect(page.getByText('Denne telefonen får ingen varsler')).toBeVisible()
  expect(await page.locator('.lv-strokes rect:not([class])').count(), 'the strip says nothing of the hours before the first picture').toBeLessThanOrEqual(2)
  await look(page, 'fjoset')

  // Alerts on, from «Gården», and the test alert.
  await page.getByRole('link', { name: 'Gården' }).tap()
  await expect(page.getByText('Av for denne telefonen')).toBeVisible()
  await look(page, 'garden')
  await page.getByRole('link', { name: 'Varsler' }).tap()
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(page.getByText(/^Prøvevarsel sendt \d\d:\d\d$/)).toBeVisible(inTime)
  await deliver(page, phone.got()[0])
  await expect(page.getByText(/^Prøvevarsel kom \d\d:\d\d$/)).toBeVisible()
  await look(page, 'varsler')
  await page.evaluate(async () => { for (const one of await (await navigator.serviceWorker.ready).getNotifications()) one.close() })

  // A mark with one tap, on «Merkinger» with the name.
  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByText('får ingen varsler')).toHaveCount(0)
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  await expect(page.getByRole('button', { name: /^Angre Lam født \d\d:\d\d$/ })).toBeVisible(inTime)
  await look(page, 'merket')
  await page.getByRole('link', { name: 'Natta' }).tap()
  await page.getByRole('link', { name: 'Merkinger' }).tap()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveText([/^Lam født \d\d:\d\dOla$/])

  // The pictures stop: one alert, and a tap on it opens «Fjøset» with the last picture and its time.
  barn.age(12 * 60)
  await expect.poll(() => phone.got().length, inTime).toBe(2)
  await page.waitForTimeout(3_000) // the receiver has looked ten times more
  expect(phone.got(), 'one, not one for each look').toHaveLength(2)
  const blind = phone.got()[1]
  const since = blind.title.match(/^Ingen bilder siden (\d\d:\d\d)$/)![1]
  await deliver(page, blind)
  await expect.poll(() => onPhone(page)).toEqual([{ title: blind.title, body: 'Grense 10 min uten bilder.', tag: 'gap' }])
  await tapAlert(context)
  await page.waitForURL(barn.url)
  await expect(page.getByText(`Gammelt bilde, ${since}`, { exact: true })).toBeVisible(inTime)
  await expect(page.getByText(`Siste bilde ${since}`, { exact: true })).toBeVisible()
  await expect(page.getByText('12 min uten bilder')).toBeVisible()
  await expect(page.getByText(/^Varsel sendt \d\d:\d\d$/)).toBeVisible()
  await look(page, 'uten-bilder')

  // The pictures are back: one more, with how long they were gone.
  await barn.upload(page, '#543', 720)
  await expect.poll(() => phone.got().length, inTime).toBe(3)
  await page.waitForTimeout(3_000)
  expect(phone.got()).toHaveLength(3)
  const back = phone.got()[2]
  expect([back.title, back.body]).toEqual(['Bildene er tilbake', expect.stringMatching(new RegExp(`^Borte i 1[23] min, ${since}–\\d\\d:\\d\\d\\.$`))])
  await deliver(page, back)
  await expect.poll(() => onPhone(page)).toEqual([{ title: back.title, body: back.body, tag: 'gap' }])
  await expect(newest).toBeVisible(inTime)
  await expect(page.getByText('Kameraet sender')).toBeVisible()
  await look(page, 'tilbake')
})
