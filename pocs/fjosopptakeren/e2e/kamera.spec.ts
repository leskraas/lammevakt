import { expect, type Page } from '@playwright/test'
import { asksFor, expectGoodPage, KEY, test, type Barn } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const inTime = { timeout: 15_000 }
const status = (page: Page) => page.getByRole('status')
/** The two rows as they read: the ring, the words and the time. */
const rows = (page: Page) => page.locator('.setup li').evaluateAll((all) => all.map((row) => [row.querySelector('[role=img]')!.getAttribute('aria-label'), ...[...row.children].slice(1).map((part) => part.textContent)].join(' | ')))
/** Where the picture and the rows stand on a phone, a small one and one with the text at 200 %. */
async function tops(page: Page) {
  const found: number[] = []
  for (const width of [195, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    found.push(...await page.locator('.setup li, .lv-shot').evaluateAll((all) => all.flatMap((part) => [part.getBoundingClientRect().top, part.getBoundingClientRect().height])))
  }
  return found
}
/** The receiver's clock stands still, so a time is what the test set. */
const at = (time: string) => `2027-04-07T${time}+02:00`

async function open(page: Page, barn: Barn) {
  await page.goto(`${barn.url}kamera`)
  await expect(status(page)).not.toHaveText('Henter status')
}

test('from «Fjøset» to the first picture: the page says by itself each thing that happens, and nothing moves', async ({ page, barn }) => {
  test.setTimeout(180_000)
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text().catch(() => '')))
  barn.setClock(at('14:10'))
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await page.getByRole('link', { name: 'Koble til kamera' }).tap()
  await expect(page.getByRole('heading', { name: 'Koble til kamera', level: 1 })).toBeFocused()
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå')
  expect(await rows(page)).toEqual(['Ikke ennå | Kameraet har logget inn | ', 'Ikke ennå | Bilde er kommet | '])
  await expect(page.locator('.no-picture')).toBeVisible()
  await expectGoodPage(page)
  const before = await tops(page)
  expect((await page.locator('.setup li').first().boundingBox())!.height).toBeGreaterThanOrEqual(56)

  const picture = await barn.draw(page, '#345')
  const happens = async (time: string, what: () => void, says: string, why?: string) => {
    barn.setClock(at(time))
    what()
    await expect(status(page)).toHaveText(says, inTime)
    await expect(page.locator('.wrong')).toHaveText(why ? [why] : [])
    expect(await tops(page), says).toEqual(before)
  }
  await happens('14:12', () => barn.logIn('mistyped'), 'Feil passord 14:12', 'Kameraet prøvde å logge inn, men passordet var feil.')
  await expect(page.locator('.wrong')).toHaveCSS('border-style', 'dashed')
  expect(await rows(page)).toEqual(['Ikke ennå | Kameraet har logget inn | ', 'Ikke ennå | Bilde er kommet | '])
  await expectGoodPage(page)
  await happens('14:20', () => barn.logIn(), 'Kameraet har logget inn 14:20')
  await expect(page.getByText('Venter på det første bildet')).toBeVisible()
  expect(await rows(page)).toEqual(['Ferdig | Kameraet har logget inn | 14:20', 'Ikke ennå | Bilde er kommet | '])
  await expectGoodPage(page)
  await happens('14:21', () => barn.send(Buffer.from('a test')), 'Fila var ikke et bilde 14:21', 'Det kom en fil fra kameraet, men den var ikke et helt bilde.')
  await happens('14:22', () => barn.send(Buffer.alloc(5_000_001)), 'Bildet var for stort 14:22', 'Det kom et bilde på over 5 MB. Så store bilder tar vi ikke imot.')
  await happens('14:23', () => barn.sendToFullDisk(picture), 'Bildet ble ikke lagret 14:23', 'Det kom et bilde, men vi fikk ikke lagret det. Feilen er hos oss, ikke i kameraet.')
  await expectGoodPage(page)

  await happens('14:24', () => barn.send(picture), 'Første bilde er kommet')
  await expect(page.getByText('Kom 14:24:00', { exact: true })).toBeVisible()
  await expect(page.locator('.lv-img')).toHaveCSS('object-fit', 'contain') // 4:3 in the 16:9 box, whole
  await expect(page.locator('.lv-img')).toHaveJSProperty('naturalHeight', 960)
  expect(await rows(page)).toEqual(['Ferdig | Kameraet har logget inn | 14:24', 'Ferdig | Bilde er kommet | 14:24'])
  await expectGoodPage(page)
  await happens('14:25', () => barn.send(picture), 'Nytt bilde er kommet')

  const all = (await Promise.all(answers)).join()
  expect(all).toContain('loggedInAt')
  for (const secret of [KEY, 'made-up']) expect(all.includes(secret), 'a secret was sent to the browser').toBe(false)
})

test('from «Tall for 7 dager» with a camera that sends: the picture from before is not called new, and the next one is', async ({ page, barn }) => {
  barn.uploadAt(at('13:00'), 100)
  barn.setClock(at('14:10'))
  barn.fill(await barn.draw(page, '#345'), [Date.parse(at('13:50'))])
  await page.goto(`${barn.url}tall`)
  await page.getByRole('link', { name: 'Koble til kamera' }).tap()
  await expect(page.getByText('Gammelt bilde, 13:50')).toBeVisible()
  await expect(status(page)).toHaveText('Siste bilde kom 13:50') // also once the picture is drawn
  await expectGoodPage(page)

  barn.setClock(at('14:20'))
  const sent = await barn.upload(page, '#543')
  await expect(status(page)).toHaveText('Nytt bilde er kommet', inTime)
  await expect(page.locator('.lv-tag')).toHaveCount(0)
  expect(await page.locator('.lv-img').evaluate(async (img: HTMLImageElement) => (await (await fetch(img.src)).arrayBuffer()).byteLength)).toBe(sent.length)

  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  await expect(page.getByRole('link', { name: 'Koble til kamera' })).toHaveCount(0)
})

test('without an answer for 5 seconds the page says that it gets no contact, never that the camera is not sending', async ({ page, barn }) => {
  await open(page, barn)
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå')
  barn.silence()
  await expect(status(page)).toHaveText('Får ikke kontakt med Lammevakt', inTime)
  expect(await rows(page)).toEqual(['Vet ikke | Kameraet har logget inn | ', 'Vet ikke | Bilde er kommet | '])
  await expect(page.locator('main')).not.toContainText(/ikke (logget|sendt)|Venter/)
  await expectGoodPage(page)
  const retry = page.getByRole('button', { name: 'Prøv igjen' })
  await retry.focus()
  await retry.tap()
  await expect(retry).toHaveText('Prøv igjen')
  barn.wake()
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå', inTime)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('the open page asks one question every 5 seconds, none while the phone is asleep, and one at once when it is taken up', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const questions = asksFor(page, '/_serverFn/')
  await open(page, barn)
  await page.waitForTimeout(10_500)
  expect(questions).toHaveLength(3)
  const hide = (hidden: boolean) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await hide(true)
  await page.waitForTimeout(11_000)
  expect(questions).toHaveLength(3)
  await hide(false)
  await expect.poll(() => questions.length, { timeout: 1_000 }).toBe(4)
  await page.waitForTimeout(5_500)
  expect(questions).toHaveLength(5)
})

test('«Koble til kamera» on «Fjøset» takes room that is empty, so «Se natta» and «Tall for 7 dager» stand still', async ({ page, barn }) => {
  await page.goto(barn.url)
  const link = page.getByRole('link', { name: 'Koble til kamera' })
  const places = async () => {
    const found = []
    for (const [width, height] of [[195, 844], [320, 568], [320, 844], [390, 844]]) {
      await page.setViewportSize({ width, height })
      for (const name of ['Se natta', 'Tall for 7 dager']) found.push((await page.getByRole('link', { name }).boundingBox())!.y)
    }
    return found
  }
  await expect(link).toBeVisible()
  const waiting = await places()
  expect(await link.boundingBox()).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 56 })
  await barn.upload(page, '#345')
  await expect(link).toHaveCount(0, inTime)
  expect(await places()).toEqual(waiting)
})
