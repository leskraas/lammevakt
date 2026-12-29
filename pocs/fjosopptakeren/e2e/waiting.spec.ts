import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, test } from './barn'

const mark = (page: Page, name: string) => page.locator('.lv-marks').getByRole('button', { name })
const strip = (page: Page) => page.locator('div.lv-slip')
const inTime = { timeout: 15_000 }
/** Does this to the marks alone: the page's questions are GETs. */
const onSave = (page: Page, act: (route: Route) => Promise<unknown>) => page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? act(route) : route.continue()))

test('marks that wait are named together with their own times, follow the farmer to every page, and one tap stores them all', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.setClock('2027-04-07T03:12:20+02:00')
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(page.locator('.lv-num')).toBeVisible()
  await onSave(page, (route) => route.abort())
  await mark(page, 'Lam født nå').tap()
  await expect(strip(page)).toHaveText('Lam født 03:12 er ikke lagret.Prøv igjen')
  barn.setClock('2027-04-07T03:14:20+02:00')
  await expect.poll(async () => page.locator('.lv-num').innerText(), inTime).toContain('2 min')
  await mark(page, 'Måtte hjelpe').tap()
  const both = 'Lam født 03:12 og Måtte hjelpe 03:14'
  await expect(strip(page)).toHaveText(`${both} er ikke lagret.Prøv igjen`)
  await expectGoodPage(page)

  const tab = (name: string) => page.getByRole('navigation', { name: 'Sider' }).getByRole('link', { name })
  for (const [way, title] of [['Natta', 'Natta'], ['Merkinger', 'Merkinger'], ['Natta', 'Natta'], ['Tall for 7 dager', 'Tall for 7 dager'], ['Gården', 'Gården'], ['Kameraet', 'Ingen bilder siden 03:12.']]) {
    await (['Natta', 'Gården'].includes(way) ? tab(way) : page.getByRole('main').getByRole('link', { name: way })).tap()
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await expect(strip(page), title).toContainText(`${both} er ikke lagret.`)
  }
  await page.unroute('**/_serverFn/**')
  await strip(page).getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(strip(page), 'it says what was stored, where it was sent from').toHaveText(`${both}Angre`, inTime)
  await tab('Fjøset').tap()
  await strip(page).getByRole('button', { name: 'Angre Måtte hjelpe 03:14' }).tap()
  await expect(strip(page), 'the last one is taken back, the other stays').toHaveCount(0)
  await tab('Natta').tap()
  await page.getByRole('main').getByRole('link', { name: 'Merkinger' }).tap()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText('03:12')
})

test('«Gården» says how the camera and the alerts stand and who is in, and leads to them', async ({ page, barn, playwright }) => {
  test.setTimeout(60_000)
  await page.goto(`${barn.url}garden`)
  const row = (name: string) => page.getByRole('main').getByRole('link', { name })
  await expect(row('Kameraet')).toHaveText('KameraetIkke koblet til')
  await expect(row('Varsler')).toHaveText(/^VarslerAv for (denne )?(telefonen|iPhonen|PC-en)$/i)
  await expect(row('Hvem er med')).toHaveText('Hvem er medDu')
  await expect(page.getByRole('main').getByRole('link')).toHaveText([/^Kameraet/, /^Varsler/, /^Hvem er med/, /^Se en natt/])
  await expectGoodPage(page)

  const others = await playwright.request.newContext()
  for (const [name, says] of [['Kari', 'Du og Kari'], ['Per', 'Du, Kari og Per'], ['Anne', 'Du, Kari, Per og 1 til']]) {
    await barn.join(others, name)
    await page.reload()
    await expect(row('Hvem er med')).toHaveText(`Hvem er med${says}`)
  }
  await others.dispose()

  barn.setClock('2027-04-07T14:20:00+02:00')
  await barn.upload(page, '#345')
  await page.reload()
  await expect(row('Kameraet')).toHaveText('KameraetSender')
  for (const [clock, says] of [['14:25', 'Ingen bilder siden 14:20'], ['14:45', 'Ingen bilder siden 14:20']]) {
    barn.setClock(`2027-04-07T${clock}:00+02:00`)
    await page.reload()
    await expect(row('Kameraet')).toHaveText(`Kameraet${says}`)
  }
})

test('«Kameraet» says what to look at when no pictures come, and has the way to connect it', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const title = page.getByRole('heading', { level: 1 })
  const rows = page.getByRole('main').getByRole('listitem')
  await page.goto(`${barn.url}kameraet`)
  await expect(title).toHaveText('Kameraet er ikke koblet til.')
  await expect(rows).toHaveText([/^Er kameraet på\?/, /^Har fjøset nett\?/])
  await expect(page.locator('.lv-main')).toHaveText('Koble til kameraet')
  await expectGoodPage(page)

  barn.setClock('2027-04-07T14:20:00+02:00')
  await barn.upload(page, '#345')
  await expect(title).toHaveText('Kameraet', inTime)
  await expect(rows).toHaveText([/^Siste bildeFor \d+\s(sek|min) siden$/, /^Tall for 7 dager/])
  await expect(page.locator('.lv-main')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Koble til på nytt' })).toHaveAttribute('href', '/kamera')

  barn.setClock('2027-04-07T14:45:00+02:00')
  await expect(title).toHaveText('Ingen bilder siden 14:20.', inTime)
  await expect(rows).toHaveText([/^Er kameraet på\?/, /^Har fjøset nett\?/])
  await expectGoodPage(page)

  barn.silence()
  await expect(page.getByRole('main').getByText('Får ikke kontakt med Lammevakt')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible()
  await expectGoodPage(page)
})
