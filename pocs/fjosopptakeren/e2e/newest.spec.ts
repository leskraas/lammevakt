import { expect, type Page } from '@playwright/test'
import { expectGoodPage, KEY, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

test('a picture the camera sends by FTP is on the phone when the page is opened, with the time it came', async ({ page, barn }) => {
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(Promise.all([answer.text().catch(() => ''), answer.allHeaders()]).then((sent) => JSON.stringify(sent)))) // '' for a body a reload cut off, or a redirect's
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })

  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible()
  await expect(page.locator('.no-picture')).toBeVisible()
  await expect(page.locator('meta[name=viewport]')).not.toHaveAttribute('content', /user-scalable|maximum-scale/) // pinch zoom stays on
  await expectGoodPage(page)
  expect(await page.locator('.no-picture').boundingBox()).toMatchObject({ x: 16, width: 390 - 2 * 16 })
  const factsTop = await page.locator('.lv-facts').evaluate((facts) => facts.getBoundingClientRect().top)

  letThrough()
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Venter')
  await expect(page.getByText('Kameraet har ikke sendt noe ennå.')).toBeVisible()
  await expect(page.locator('.no-picture')).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(0)
  await expectGoodPage(page)

  await barn.upload(page, '#543')
  const sent = await barn.upload(page, '#345')
  await Promise.all(answers) // a reload drops the bodies not read yet
  await page.reload()
  const came = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  await expect(page.getByText(`Kom ${came}`, { exact: true })).toBeVisible()
  const picture = page.getByRole('img', { name: `Siste bilde fra fjøset, ${came.slice(0, 5)}`, exact: true })
  await expect(picture).toHaveJSProperty('naturalHeight', 960)
  await expect(picture).toHaveCSS('object-fit', 'contain') // a 4:3 picture in the 16:9 box, whole
  const shown = await page.request.get(await picture.evaluate((img: HTMLImageElement) => img.currentSrc))
  expect(await shown.body()).toEqual(sent)
  await expectGoodPage(page)
  expect(await page.locator('.lv-facts').evaluate((facts) => facts.getBoundingClientRect().top), 'the facts have not moved').toBe(factsTop)

  expect((await page.request.get(`${barn.url}bilde/unknown`)).status()).toBe(502)
  await expect.poll(barn.log).toContain('The receiver answered 404')
  expect(barn.log()).not.toContain(KEY)
  const all = (await Promise.all(answers)).join()
  expect(all.includes('Venter på det første bildet'), 'the scripts were read too').toBe(true)
  expect(all.includes(KEY), 'the key was sent to the browser').toBe(false)
})

test('a picture that is slow or never comes leaves the page saying that it is fetching, never a time over an empty box', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  let fail = () => {}
  const failed = new Promise<void>((resolve) => (fail = resolve))
  await page.route('**/bilde/**', async (route) => {
    await failed
    await route.fulfill({ status: 502 })
  })
  const expectFetching = async () => {
    await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible()
    await expect(page.locator('.no-picture')).toBeVisible()
    await expect(page.getByRole('img')).toHaveCount(0)
    await expect(page.getByText('Kom')).toHaveCount(0)
    await expect(page.getByRole('status')).toBeEmpty()
  }

  const asked = page.waitForRequest('**/bilde/**')
  await page.goto(barn.url)
  await asked
  await expectFetching()

  fail()
  await page.waitForLoadState('networkidle')
  await expectFetching()
})

const age = (page: Page) => page.locator('.lv-num')
/** A new picture has 15 seconds to show. */
const inTime = { timeout: 15_000 }

test('the age goes on counting, and from 1 minute the page no longer says that the camera sends', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  barn.age(52)
  await page.goto(barn.url)
  await expect(age(page)).toHaveText(/^5\d sek siden siste bilde$/)
  await expect(page.getByRole('status')).toHaveText('Kameraet sender')
  await expect(page.getByText('Grense 10 min')).toBeVisible()
  const counted = await page.evaluate(async () => {
    const seen = new Set<string>()
    while (!seen.has('1 min siden siste bilde')) {
      seen.add(document.querySelector('.lv-num')!.textContent!)
      await new Promise(requestAnimationFrame)
    }
    return [...seen]
  })
  expect(counted.slice(-5), 'every second, though the page asks only every fifth').toEqual([56, 57, 58, 59].map((n) => `${n} sek siden siste bilde`).concat('1 min siden siste bilde'))
  await expect(page.getByRole('status')).toHaveText('Venter')

  barn.age(4 * 60 + 5)
  await expect(age(page)).toHaveText('4 min siden siste bilde', inTime)
  await expect(page.getByRole('status')).toHaveText('Venter')
  await expectGoodPage(page)

  barn.age((52 * 60 + 8) * 60 + 5)
  await expect(age(page)).toHaveText('52 t 8 min siden siste bilde', inTime)
  await expectGoodPage(page)

  barn.age(2 * 60 * 60 + 5)
  await expect(age(page)).toHaveText('2 t siden siste bilde', inTime)

  barn.age(-20) // the receiver's clock was set back after the picture came
  await expect(age(page)).toHaveText('0 sek siden siste bilde', inTime)
})

test('after 12 seconds without an answer the page no longer says what it knew, whatever the phone’s clock does', async ({ page, barn }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const right = Date.now
    Date.now = () => right() + ((window as any).wrong_ ?? 0)
  })
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(page.getByRole('status')).toHaveText('Kameraet sender')
  const src = await page.getByRole('img').getAttribute('src')
  const expectSilence = async () => {
    await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible(inTime)
    await expect(page.getByRole('status')).toBeEmpty()
    await expect(page.getByText('Kom')).toHaveCount(0)
    await expect(page.getByRole('img')).toHaveAttribute('src', src!)
  }

  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.waitForTimeout(6_000)
  await expect(age(page), 'one question without an answer is not silence').toBeVisible()
  await expectSilence()
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  await expect(age(page)).toBeVisible(inTime)

  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.evaluate(() => ((window as any).wrong_ = -3_600_000))
  await expectSilence()
})

test('a new picture takes the old one’s place by itself, together with its time and age', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  barn.age(30)
  await page.route('**/bilde/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    await route.continue()
  })
  await page.goto(barn.url)
  await expect(page.getByRole('img')).toBeVisible()
  const old = await page.getByRole('img').getAttribute('src')

  // What stands on the screen, frame by frame.
  await page.evaluate(() => {
    const frames = ((window as any).frames_ = new Set<string>())
    const look = () => {
      const img = document.querySelector<HTMLImageElement>('.lv-img')
      const drawn = img && img.complete && img.naturalWidth > 0 && img.currentSrc === img.src
      const [came, seconds] = ['.lv-facts', '.lv-num'].map((part) => document.querySelector(part)?.textContent ?? '')
      frames.add(JSON.stringify([drawn ? img.getAttribute('src') : 'no picture', came, parseInt(seconds) >= 30 ? 'old' : 'new']))
      requestAnimationFrame(look)
    }
    look()
  })
  const sent = await barn.upload(page, '#543')
  await expect(page.getByRole('img')).not.toHaveAttribute('src', old!, inTime)
  await page.waitForTimeout(500)

  const src = await page.getByRole('img').getAttribute('src')
  expect(await (await page.request.get(new URL(src!, barn.url).href)).body()).toEqual(sent)
  const frames = await page.evaluate(() => [...(window as any).frames_].map((frame) => JSON.parse(frame)))
  const came = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  expect(frames).toEqual([[old, expect.stringMatching(/^Kom /), 'old'], [src, `Kom ${came}Grense 10 min`, 'new']])
})

test('a picture that takes over 5 seconds to download is fetched once and shown, while the page goes on saying what it knows', async ({ page, barn, context }) => {
  test.setTimeout(90_000)
  const downloads: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/bilde/')) downloads.push(pathname)
  })
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  const sent = await barn.upload(page, '#345')
  // Not with page.route: it turns the browser's cache off, and then the downloads can't be counted.
  const network = await context.newCDPSession(page)
  await network.send('Network.enable')
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: sent.length / 7, uploadThroughput: -1 })

  // The receiver has a picture, so the page may not say that none has come.
  await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible(inTime)
  await expect(page.getByRole('img')).toBeVisible(inTime)
  const first = await page.getByRole('img').getAttribute('src')

  await page.evaluate(() => {
    const rows = ((window as any).rows_ = new Set<string>())
    const look = () => {
      rows.add(document.querySelector('.number-row')!.textContent!.replace(/\d+/, 'N'))
      requestAnimationFrame(look)
    }
    look()
  })
  await barn.upload(page, '#543')
  await expect.poll(() => downloads.length, inTime).toBe(2)
  await barn.upload(page, '#354') // the camera does not wait for a slow phone
  await expect(page.getByRole('img')).toHaveAttribute('src', downloads[1], inTime)
  await expect.poll(() => downloads.length, inTime).toBe(3)
  await expect(page.getByRole('img')).toHaveAttribute('src', downloads[2], inTime)
  expect(first).toBe(downloads[0])
  expect(new Set(downloads).size, 'each picture once').toBe(3)
  expect(await page.evaluate(() => [...(window as any).rows_])).toEqual(['N sek siden siste bilde'])
})

test('a download that stalls is given up after a minute, and the picture is fetched again', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.clock.install()
  let downloads = 0
  await page.route('**/bilde/**', async (route) => {
    if (downloads++ > 0) await route.continue() // the first never gets an answer
  })
  await page.goto(barn.url)
  await expect.poll(() => downloads).toBe(1)
  await page.clock.fastForward(50_000)
  await page.waitForTimeout(6_000)
  expect(downloads, 'not given up yet').toBe(1)
  await page.clock.fastForward(10_000)
  await expect(page.getByRole('img')).toBeVisible(inTime)
})

test('a slow answer does not make the picture older', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  barn.age(20)
  const at = (await barn.receivedAt()).getTime()
  await page.route('**/_serverFn/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4_000))
    await route.continue()
  })
  await page.goto(barn.url)
  await expect(age(page)).toBeVisible()
  const shown = parseInt((await age(page).textContent())!)
  expect(Math.abs(shown - (Date.now() - at) / 1000)).toBeLessThan(2)
})

test('a phone whose clock is an hour wrong shows the same age', async ({ page, barn, browser }) => {
  await barn.upload(page, '#345')
  barn.age(4 * 60 + 20)
  for (const wrong of [0, 3_600_000, -3_600_000]) {
    const context = await browser.newContext()
    await context.addInitScript((ms) => {
      const right = Date.now
      Date.now = () => right() + ms
    }, wrong)
    const phone = await context.newPage()
    await phone.goto(barn.url)
    await expect(age(phone), `${wrong} ms wrong`).toHaveText('4 min siden siste bilde')
    await context.close()
  }
})

test('the open page asks every 5 seconds, fetches each picture once, and asks at once when it is visible again', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const questions: number[] = []
  const downloads: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/_serverFn/')) questions.push(Date.now())
    if (pathname.startsWith('/bilde/')) downloads.push(pathname)
  })
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(page.getByRole('img')).toBeVisible()
  await barn.upload(page, '#543')
  await expect.poll(() => questions.length, { timeout: 25_000 }).toBe(5)
  const gaps = questions.slice(1).map((at, i) => at - questions[i])
  expect(Math.min(...gaps)).toBeGreaterThan(4_800) // the timer is exact, the test's own clock is not
  expect(Math.max(...gaps)).toBeLessThan(6_000)
  await page.waitForTimeout(1_000)
  expect(downloads).toHaveLength(2)
  expect(new Set(downloads).size).toBe(2)

  const turn = (hidden: boolean) =>
    page.evaluate((now) => {
      Object.defineProperty(document, 'hidden', { value: now, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await turn(true)
  await page.waitForTimeout(500)
  expect(questions).toHaveLength(5)
  await turn(false)
  await expect.poll(() => questions.length, { timeout: 1_000 }).toBe(6)
})

test('on a phone on its side the picture, the age and the facts are all on the screen', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto(barn.url)
  for (const part of [page.getByRole('status'), page.getByRole('img'), age(page), page.getByText(/^Kom /), page.getByText('Grense 10 min')]) {
    await expect(part).toBeInViewport({ ratio: 1 })
  }

  await page.setViewportSize({ width: 422, height: 195 }) // the same phone with everything at 200 %
  expect((await page.locator('.lv-shot').boundingBox())!.height, 'the picture is still a picture').toBeGreaterThanOrEqual(140)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(422)
})

test('a wrong address answers in Norwegian', async ({ page, barn }) => {
  expect((await page.goto(`${barn.url}finnes-ikke`))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
  await expectGoodPage(page)
})
