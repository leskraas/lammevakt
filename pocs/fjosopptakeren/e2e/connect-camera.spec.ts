import { expect, type Page } from '@playwright/test'
import { asksFor, downloadsOf, expectGoodPage, KEY, test, type Barn } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const inTime = { timeout: 15_000 }
const status = (page: Page) => page.getByRole('main').getByRole('status').first() // the last one is what Claude sees
/** The two rows as they read: the ring, the words and the time. */
const rows = (page: Page) => page.locator('.lv-rows li').evaluateAll((all) => all.map((row) => [row.querySelector('[role=img]')!.getAttribute('aria-label'), ...[...row.querySelector('span')!.childNodes, ''].slice(0, 2).map((part) => (typeof part === 'string' ? part : part.textContent))].join(' | ')))
/** Where the picture and the two ways on stand. With the text at 200 % (195) the page scrolls, and only the picture stands. */
async function tops(page: Page) {
  const found: number[] = []
  for (const width of [195, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const parts = [page.locator('.lv-shot'), ...(width > 280 ? ['Let etter kameraet', 'Bruk en PC'].map((name) => page.locator('.lv-foot').getByText(name)) : [])]
    for (const part of parts) found.push(...await part.evaluate((part) => [part.getBoundingClientRect().top, part.getBoundingClientRect().height]))
  }
  return found
}
/** The receiver's clock stands still, so a time is what the test set. */
const at = (time: string) => `2027-04-07T${time}+02:00`

/** Sleeps or wakes the phone. */
const hide = (page: Page, hidden: boolean) => page.evaluate((hidden) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}, hidden)

async function open(page: Page, barn: Barn) {
  await page.goto(`${barn.url}kamera`)
  await expect(status(page)).not.toHaveText('Henter status.')
}

test('from «Fjøset» to the first picture: the page says by itself each thing that happens, and nothing moves', async ({ page, barn }) => {
  test.setTimeout(180_000)
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text().catch(() => '')))
  barn.setClock(at('14:10'))
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Kameraet er ikke koblet til.' })).toBeVisible()
  await page.getByRole('link', { name: 'Koble til kameraet' }).tap()
  await expect(page.getByRole('heading', { name: 'Koble til kamera', level: 1 })).toBeFocused()
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.')
  expect(await rows(page)).toEqual(['Ikke ennå | Kameraet har logget inn | ', 'Ikke ennå | Bilde er kommet | '])
  await expect(page.locator('.lv-none')).toBeVisible()
  await expectGoodPage(page)
  let before = await tops(page)
  expect((await page.locator('.lv-rows li').first().boundingBox())!.height).toBeGreaterThanOrEqual(56)

  const picture = await barn.draw(page, '#345')
  const happens = async (time: string, what: () => void, says: string, why?: string) => {
    barn.setClock(at(time))
    what()
    await expect(status(page)).toHaveText(says, inTime)
    await expect(page.locator('.lv-later')).toHaveText(why ? [why] : [])
    expect(await tops(page), says).toEqual(before)
  }
  await happens('14:12', () => barn.logIn('mistyped'), 'Feil passord 14:12.', 'Kameraet prøvde å logge inn, men passordet var feil.')
  await expect(page.locator('.lv-later')).toHaveCSS('border-style', 'dashed')
  expect(await rows(page)).toEqual(['Ikke ennå | Kameraet har logget inn | ', 'Ikke ennå | Bilde er kommet | '])
  await expectGoodPage(page)
  await happens('14:20', () => barn.logIn(), 'Kameraet har logget inn 14:20. Venter på det første bildet.')
  expect(await rows(page)).toEqual(['Ferdig | Kameraet har logget inn | 14:20', 'Ikke ennå | Bilde er kommet | '])
  await expectGoodPage(page)
  await happens('14:21', () => barn.send(Buffer.from('a test')), 'Fila var ikke et helt bilde 14:21.', 'Det kom en fil fra kameraet, men den var ikke et bilde, eller bare en del av et.')
  await happens('14:22', () => barn.send(Buffer.alloc(5_000_001)), 'Bildet var for stort 14:22.', 'Det kom et bilde på over 5 MB. Så store bilder tar vi ikke imot.')
  await happens('14:23', () => barn.sendToFullDisk(picture), 'Bildet ble ikke lagret 14:23.', 'Det kom et bilde, men vi fikk ikke lagret det. Feilen er hos oss, ikke i kameraet.')
  await expectGoodPage(page)

  barn.setClock(at('14:24'))
  barn.send(picture)
  await expect(status(page)).toHaveText('Første bilde er kommet. Kom 14:24:00.', inTime)
  await expect(page.locator('.lv-later')).toHaveCount(0)
  const ways = (all: number[]) => [...all.slice(4, 8), ...all.slice(10)] // «Let etter kameraet» and «Bruk en PC» at 320 and 390 px
  const first = await tops(page)
  expect(ways(first), 'only the place of the picture gets the camera’s shape, once').toEqual(ways(before))
  before = first
  await expect(page.locator('.lv-main'), 'one light button per screen').toHaveText('Ferdig')
  await expect(page.locator('.lv-img')).toHaveCSS('object-fit', 'contain') // 4:3 in the 16:9 box, whole
  await expect(page.locator('.lv-img')).toHaveJSProperty('naturalHeight', 960)
  expect(await rows(page)).toEqual(['Ferdig | Kameraet har logget inn | 14:24', 'Ferdig | Bilde er kommet | 14:24'])
  await expectGoodPage(page)
  await happens('14:25', () => barn.send(picture), 'Nytt bilde er kommet. Kom 14:25:00.')

  const all = (await Promise.all(answers)).join()
  expect(all).toContain('loggedInAt')
  for (const secret of [KEY, 'made-up']) expect(all.includes(secret), 'a secret was sent to the browser').toBe(false)
})

test('with a camera that sends: the picture from before is not called new, and the next one is', async ({ page, barn }) => {
  barn.uploadAt(at('13:00'), 100)
  barn.setClock(at('14:10'))
  barn.fill(await barn.draw(page, '#345'), [Date.parse(at('13:50'))])
  await page.goto(`${barn.url}kameraet`)
  await page.getByRole('link', { name: 'Koble til på nytt' }).tap()
  await expect(page.getByText('Gammelt bilde, 13:50')).toBeVisible()
  await expect(status(page)).toHaveText('Siste bilde kom 13:50. Venter på et nytt bilde.') // also once the picture is drawn
  await expectGoodPage(page)

  barn.setClock(at('14:20'))
  const sent = await barn.upload(page, '#543')
  await expect(status(page)).toHaveText(/^Nytt bilde er kommet\. Kom /, inTime)
  await expect(page.locator('.lv-tag')).toHaveCount(0)
  expect(await page.locator('.lv-img').evaluate(async (img: HTMLImageElement) => (await (await fetch(img.src)).arrayBuffer()).byteLength)).toBe(sent.length)

  await page.getByRole('link', { name: 'Ferdig' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  await expect(page.getByRole('link', { name: 'Koble til kamera' })).toHaveCount(0)
})

test('without an answer for 5 seconds the page says that it gets no contact, never that the camera is not sending', async ({ page, barn }) => {
  await open(page, barn)
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.')
  barn.silence()
  await expect(status(page)).toHaveText('Får ikke kontakt med Lammevakt.', inTime)
  expect(await rows(page)).toEqual(['Vet ikke | Kameraet har logget inn | ', 'Vet ikke | Bilde er kommet | '])
  await expect(page.locator('main')).not.toContainText(/ikke (logget|sendt)|Venter/)
  await page.getByRole('button', { name: 'Let etter kameraet' }).tap()
  await expect(page.getByRole('alert')).toHaveText('Får ikke åpnet siden som leter.', inTime)
  await expectGoodPage(page)
  const retry = page.getByRole('button', { name: 'Prøv igjen' })
  await retry.focus()
  await retry.tap()
  await expect(retry).toHaveText('Prøv igjen')
  barn.wake()
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.', inTime)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('a picture that does not come through is not taken for a receiver that is silent, and hides nothing newer', async ({ page, barn }) => {
  test.setTimeout(90_000)
  barn.setClock(at('14:10'))
  await open(page, barn)
  await page.route('**/bilde/**', () => {}) // no byte comes
  barn.setClock(at('14:20'))
  await barn.upload(page, '#345')
  await expect(status(page)).toHaveText('Henter bildet.', inTime)
  await expect(status(page)).toHaveText('Får ikke hentet bildet. Kom 14:20:00.', inTime)
  expect(await rows(page)).toEqual(['Ferdig | Kameraet har logget inn | 14:20', 'Ferdig | Bilde er kommet | 14:20'])
  const retry = page.getByRole('button', { name: 'Prøv igjen' })
  await expect(retry).toBeVisible()
  await expectGoodPage(page)

  barn.setClock(at('14:21'))
  barn.logIn('mistyped')
  await expect(status(page)).toHaveText('Feil passord 14:21.', inTime)
  await expect(retry).toHaveCount(0)
  await page.waitForTimeout(6_000)
  await expect(status(page)).toHaveText('Feil passord 14:21.')
  barn.silence()
  await expect(status(page)).toHaveText('Får ikke kontakt med Lammevakt.', inTime)
  await expect(page.locator('.lv-rows li [aria-label="Vet ikke"], .lv-rows li [aria-label=Ferdig]')).toHaveCount(2)
  barn.wake()
  await expect(status(page)).toHaveText('Feil passord 14:21.', inTime)
})

test('the camera’s first picture ever is called the first, also when it came before the page had heard anything', async ({ page, barn }) => {
  barn.setClock(at('14:10'))
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`${barn.url}kamera`)
  const picture = await barn.draw(page, '#345')
  barn.send(picture)
  answer()
  await expect(status(page)).toHaveText(/^Første bilde er kommet\. Kom /, inTime)
})

test('the last of several pictures that came while the phone slept is not called the first', async ({ page, barn }) => {
  barn.setClock(at('14:10'))
  await open(page, barn)
  const picture = await barn.draw(page, '#345')
  await hide(page, true)
  for (const time of ['14:12', '14:13']) {
    barn.setClock(at(time))
    barn.send(picture)
  }
  await hide(page, false)
  await expect(status(page)).toHaveText(/^Nytt bilde er kommet\. Kom /, inTime)
})

test('the time the phone slept does not count as silence, also after a lost question', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await open(page, barn)
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.waitForRequest('**/_serverFn/**')
  await page.waitForTimeout(300)
  await hide(page, true)
  await page.unroute('**/_serverFn/**')
  await page.route('**/_serverFn/**', () => {}) // the answer is on its way
  await page.waitForTimeout(8_000)
  await hide(page, false)
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(500)
    await expect(status(page)).not.toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 1 })
  }
  await expect(status(page)).toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 3_000 })
})

test('times with a date fit in the rows, and nothing moves when a picture comes', async ({ page, barn }) => {
  barn.setClock('2027-09-23T22:58:00+02:00') // the longest month
  barn.logIn()
  barn.fill(await barn.draw(page, '#345'), [Date.parse('2027-09-23T22:59:00+02:00')])
  barn.setClock('2027-09-25T14:20:00+02:00')
  await open(page, barn)
  await expect(status(page)).toHaveText('Siste bilde kom 23. september 22:59. Venter på et nytt bilde.')
  await expect(page.getByRole('img', { name: /bilde fra fjøset/i })).toBeVisible()
  const fits = () => page.locator('.lv-rows li').evaluateAll((all) => all.every((row) => row.scrollWidth <= row.clientWidth))
  const before = await tops(page)
  for (const width of [195, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await fits(), `${width} px`).toBe(true)
  }
  await barn.upload(page, '#543')
  await expect(status(page)).toHaveText(/^Nytt bilde er kommet\. Kom /, inTime)
  expect(await tops(page)).toEqual(before)
  barn.setClock('2027-09-27T14:20:00+02:00')
  barn.logIn()
  barn.setClock('2027-09-29T14:20:00+02:00')
  await expect(status(page)).toHaveText('Kameraet har logget inn 27. september 14:20. Venter på et nytt bilde.', inTime)
  expect(await tops(page)).toEqual(before)
})

test('the open page asks one question every 5 seconds, none while the phone is asleep, and one at once when it is taken up, and fetches a picture once', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  const questions = asksFor(page, '/_serverFn/')
  const downloads = await downloadsOf(page)
  await open(page, barn)
  await page.waitForTimeout(10_500)
  expect(questions).toHaveLength(3)
  await hide(page, true)
  await page.waitForTimeout(11_000)
  expect(questions).toHaveLength(3)
  await hide(page, false)
  await expect.poll(() => questions.length, { timeout: 1_000 }).toBe(4)
  await page.waitForTimeout(5_500)
  expect(questions).toHaveLength(5)
  expect(downloads, 'one picture is fetched once').toHaveLength(1)
})

test('«Koble til kameraet» on «Fjøset» goes when the first picture comes, and the marks and the tabs stand still', async ({ page, barn }) => {
  await page.goto(barn.url)
  const link = page.getByRole('link', { name: 'Koble til kameraet' })
  const places = async () => {
    const found = []
    for (const [width, height] of [[320, 568], [320, 844], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width, height })
      found.push(await page.locator('.lv-marks button, .lv-tabs a').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON())))
    }
    return found
  }
  await expect(link).toBeVisible()
  await link.focus()
  const waiting = await places()
  expect(await link.boundingBox()).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 58 })
  await barn.upload(page, '#345')
  await expect(link).toHaveCount(0, inTime)
  await expect(page.locator('.lv-num')).toBeVisible()
  expect(await places()).toEqual(waiting)
})

test('on a phone on its side «Koble til kamera» has the picture beside the words, over nothing', async ({ page, barn }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await open(page, barn)
  const shot = (await page.locator('.lv-shot').boundingBox())!
  for (const part of [page.getByRole('heading', { name: 'Koble til kamera', level: 1 }), status(page), page.getByRole('button', { name: 'Let etter kameraet' }), page.getByRole('link', { name: 'Bruk en PC' })]) {
    await expect(part).toBeInViewport({ ratio: 1 })
    expect((await part.boundingBox())!.x).toBeGreaterThanOrEqual(shot.x + shot.width)
  }
})
