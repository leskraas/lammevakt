import { devices, expect } from '@playwright/test'
import { test } from './barn'
import { deliver, giveSubscription, inTime, onPhone, tapAlert } from './push'

test.use({ channel: 'chromium', userAgent: devices['Pixel 7'].userAgent, letIn: false, watches: true })

const clock = (at: Date) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(at)

/** Criterion 1 of #201. */
test('day one in one run: in by an invitation, the newest picture, the test alert, one blind alert that opens «Fjøset», and one when the pictures are back', async ({ page, context, barn }) => {
  test.setTimeout(90_000)
  const phone = await giveSubscription(context, barn, '/mine')
  const titles = () => phone.got().map(({ title }) => title)
  const newest = page.getByRole('img', { name: 'Siste bilde fra fjøset' })

  await page.goto(await barn.invite())
  await page.getByLabel('Hva heter du?').fill('Mads')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expect(page).toHaveURL(barn.url)
  await barn.upload(page, '#345')
  await expect(newest).toBeVisible(inTime)
  await expect(page.locator('main')).toContainText(/\d+\ssek siden siste bilde/)

  await page.getByRole('link', { name: 'Gården' }).tap()
  await page.getByRole('link', { name: /^Varsler/ }).tap()
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(page.getByRole('heading', { name: 'Varsler er på.' })).toBeVisible(inTime)
  await expect.poll(titles, inTime).toEqual(['Prøvevarsel'])
  await deliver(page, phone.got()[0])
  await expect(page.getByText(/^Prøvevarsel kom \d\d:\d\d$/)).toBeVisible()
  await page.waitForTimeout(1_500)
  expect(titles(), 'pictures come').toEqual(['Prøvevarsel'])

  barn.age(11 * 60)
  const last = clock(await barn.receivedAt()), blind = `Ingen bilder siden ${last}`
  await expect.poll(titles, inTime).toEqual(['Prøvevarsel', blind])
  await page.waitForTimeout(2_000)
  expect(titles(), 'one, and no more').toHaveLength(2)
  await deliver(page, phone.got()[1])
  await expect.poll(() => onPhone(page)).toContainEqual({ title: blind, body: 'Grense 10 min uten bilder.', tag: 'gap' })
  await tapAlert(context)
  await expect(page).toHaveURL(barn.url)
  await expect(page.getByRole('img', { name: /bilde fra fjøset/ })).toBeVisible(inTime)
  await expect(page.getByText(`Gammelt bilde, ${last}`)).toBeVisible(inTime)
  await expect(page.getByText(/^Varsel sendt \d\d:\d\d$/)).toBeVisible(inTime)

  await barn.upload(page, '#543')
  await expect.poll(titles, inTime).toEqual(['Prøvevarsel', blind, 'Bildene er tilbake'])
  expect(phone.got()[2].body).toMatch(new RegExp(`^Borte i 1[12] min, ${last}–${clock(await barn.receivedAt())}\\.$`))
  await expect(newest).toBeVisible(inTime)
  await page.waitForTimeout(1_500)
  expect(titles()).toHaveLength(3)
})

for (const [what, claudeSettings] of [
  ['neither setting', {}],
  ['a key and no yes', { ANTHROPIC_API_KEY: 'made-up-claude-key' }],
  ['a yes and no key', { CLAUDE_SEES_BARN: 'yes' }],
] as const) {
  test.describe(`with ${what}`, () => {
    test.use({ claudeSettings, letIn: true })
    /** Criterion 8. `sight.spec.ts` has the page's side of it. */
    test('no picture from the barn is sent to Claude from any page', async ({ page, barn }) => {
      for (const path of ['kamera', '', 'kameraet', 'natta', 'se-en-natt']) {
        await page.goto(barn.url + path)
        await page.waitForLoadState('networkidle')
        await barn.upload(page, '#345')
        await page.waitForTimeout(path === 'kamera' ? 6_000 : 1_500) // «Koble til kameraet» would ask about each new picture
      }
      expect(barn.claude.asked).toEqual([])
    })
  })
}
