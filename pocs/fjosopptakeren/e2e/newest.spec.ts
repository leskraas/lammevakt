import { expect, type Page } from '@playwright/test'
import { CODE, expectGoodPage, KEY, shownBytes, test } from './barn'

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
  await expect(chip(page)).toHaveText('Venter')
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
  expect(await shownBytes(page)).toEqual(sent)
  await expectGoodPage(page)
  expect(await page.locator('.lv-facts').evaluate((facts) => facts.getBoundingClientRect().top), 'the facts have not moved').toBe(factsTop)

  expect(await page.evaluate(async () => (await fetch('/bilde/unknown')).status)).toBe(502)
  await expect.poll(barn.log).toContain('The receiver answered 404')
  expect(barn.log()).not.toContain(KEY)
  const all = (await Promise.all(answers)).join()
  expect(all.includes('Venter på det første bildet'), 'the scripts were read too').toBe(true)
  for (const secret of [KEY, CODE]) expect(all.includes(secret), 'a secret was sent to the browser').toBe(false)
})

test('for the first 5 seconds without the picture the page says that it is fetching, never a time over an empty box', async ({ page, barn }) => {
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
    await expect(chip(page)).toBeEmpty()
  }

  const asked = page.waitForRequest('**/bilde/**')
  await page.goto(barn.url)
  await asked
  await expectFetching()

  fail()
  await page.waitForLoadState('networkidle')
  await expectFetching()
})

const chip = (page: Page) => page.getByRole('status').first() // the header's. The other is the bar over the marks
const again = (page: Page) => page.getByRole('button', { name: /^Prøv/ })
const age = (page: Page) => page.locator('.lv-num')
/** A new picture has 15 seconds to show. */
const inTime = { timeout: 15_000 }

test('the age goes on counting, and from 1 minute the page no longer says that the camera sends', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  barn.age(52)
  await page.goto(barn.url)
  await expect(age(page)).toHaveText(/^5\d sek siden siste bilde$/)
  await expect(chip(page)).toHaveText('Kameraet sender')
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
  await expect(chip(page)).toHaveText('Venter')

  barn.age(4 * 60 + 5)
  await expect(age(page)).toHaveText('4 min siden siste bilde', inTime)
  await expect(chip(page)).toHaveText('Venter')
  await expectGoodPage(page)

  barn.age((52 * 60 + 8) * 60 + 5)
  await expect(age(page)).toHaveText('52 t 8 min uten bilder', inTime)
  await expectGoodPage(page)
  await page.setViewportSize({ width: 320, height: 844 })
  expect((await page.locator('.number-row').boundingBox())!.height, 'one line, so the facts stay where they are').toBeLessThan(51)
  await page.setViewportSize({ width: 390, height: 844 })

  barn.age(2 * 60 * 60 + 5)
  await expect(age(page)).toHaveText('2 t uten bilder', inTime)

  barn.age(-20) // the receiver's clock was set back after the picture came
  await expect(age(page)).toHaveText('0 sek siden siste bilde', inTime)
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
  expect(await shownBytes(page)).toEqual(sent)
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

  await page.evaluate(() => {
    const rows = ((window as any).rows_ = new Set<string>())
    const look = () => {
      rows.add(document.querySelector('.number-row')!.textContent!.replace(/\d+/, 'N'))
      requestAnimationFrame(look)
    }
    look()
  })
  const second = await barn.upload(page, '#543')
  await expect.poll(() => downloads.length, inTime).toBe(2)
  const third = await barn.upload(page, '#354') // the camera does not wait for a slow phone
  await expect.poll(async () => (await shownBytes(page)).equals(second), inTime).toBe(true)
  await expect.poll(() => downloads.length, inTime).toBe(3)
  await expect.poll(async () => (await shownBytes(page)).equals(third), inTime).toBe(true)
  expect(new Set(downloads).size, 'each picture once').toBe(3)
  expect(await page.evaluate(() => [...(window as any).rows_])).toEqual(['N sek siden siste bilde'])
})

const noAnswer = (page: Page) => page.getByText('Får ikke kontakt med Lammevakt')
const amber = 'rgb(255, 180, 61)'

/** Notes, frame by frame, what the page says and how it looks. `seen` gives each different screen once, with N for the numbers. */
async function watch(page: Page) {
  await page.evaluate((amber) => {
    const screens = ((window as any).screens_ = new Set<string>())
    const look = () => {
      const [chip, row, number, facts, tag, img] = ['.lv-chip', '.number-row', '.lv-num', '.lv-facts', '.lv-tag', '.lv-img'].map((part) => document.querySelector(part))
      const words = [chip, row, facts, tag].map((part) => part?.textContent?.replace(/\d[\d:]*/g, 'N') ?? '')
      const looks = [[chip, number].map((part) => part && getComputedStyle(part).color === amber ? 'amber' : '-'), img ? getComputedStyle(img).filter : 'no picture']
      screens.add([...words, ...looks.flat()].join(' | '))
      requestAnimationFrame(look)
    }
    look()
  }, amber)
  return () => page.evaluate(() => [...(window as any).screens_] as string[])
}

test('at 10 minutes without a picture everything turns at once: the page can’t see the barn, and since when', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  barn.age(590)
  await page.goto(barn.url)
  await expect(age(page)).toHaveText('9 min siden siste bilde')
  const factsTop = () => page.locator('.lv-facts').evaluate((facts) => facts.getBoundingClientRect().top)
  const before = await factsTop()
  const seen = await watch(page)

  await expect(age(page)).toHaveText('10 min uten bilder', inTime)
  await page.waitForTimeout(500)
  expect(await seen()).toEqual([
    'Venter | N min siden siste bilde | Kom NGrense N min |  | - | - | none',
    'Ser ikke fjøset | N min uten bilder | Ingen bilder siden NGrense N min | Gammelt bilde, N | amber | amber | brightness(0.38)',
  ])
  const at = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' }).slice(0, 5)
  await expect(page.getByText(`Ingen bilder siden ${at}`, { exact: true })).toBeVisible()
  await expect(page.getByText(`Gammelt bilde, ${at}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: `Gammelt bilde fra fjøset, ${at}`, exact: true })).toBeVisible()
  expect(await factsTop(), 'the facts have not moved').toBe(before)
  await expectGoodPage(page)

  barn.age(19 * 60 * 60)
  await expect(age(page)).toHaveText('19 t uten bilder', inTime)
  await expect(page.locator('.lv-tag')).toHaveText(/^Gammelt bilde, \d\d:\d\d$/)
  barn.age((Date.now() - Date.parse('2026-04-18T21:04:30Z')) / 1000) // summer time in Norway: two hours ahead
  await expect(page.getByText('Ingen bilder siden 18.\u00a0april 23:04', { exact: true })).toBeVisible(inTime)
  await expect(page.locator('.lv-tag')).toHaveText('Gammelt bilde, 18.\u00a0april 23:04')
  await expectGoodPage(page)

  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  await barn.upload(page, '#543')
  await expect(page.getByRole('heading', { name: 'Henter siste bilde' }), 'no amber once the receiver has a newer picture').toBeVisible(inTime)
  await expect(chip(page)).toBeEmpty()
  letThrough()
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)
  await expect(page.locator('.lv-tag')).toHaveCount(0)
})

test('when the receiver does not answer the page says so within 5 seconds, never in amber, and finds its way back', async ({ page, barn }) => {
  test.setTimeout(120_000)
  const retry = again(page)
  barn.silence()
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible()
  await expect(noAnswer(page)).toBeVisible({ timeout: 5_500 })
  await expect(chip(page)).toHaveText('Vet ikke')
  await expect(age(page)).toHaveText(/^\d sek uten svar$/)
  await expect(page.locator('.no-picture')).toBeVisible()
  await expect(page.getByText('Bilde')).toHaveCount(0)
  await expectGoodPage(page)

  await retry.focus()
  barn.wake()
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible(inTime)
  await expect(retry).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Fjøset' }), 'the focus is not lost with the button').toBeFocused()

  await barn.upload(page, '#345')
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)
  barn.age(40)
  await expect(age(page)).toHaveText(/^4\d sek siden/, inTime)
  const at = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  barn.silence()
  const seen = await watch(page)
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(page.getByText(new RegExp(`^Bilde ${at}, (4|5)\\d\\ssek\\sgammelt$`))).toBeVisible()
  await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toHaveCSS('filter', 'none')
  await expect(page.getByText(`Gammelt bilde, ${at.slice(0, 5)}`, { exact: true })).toBeVisible(inTime) // from 1 minute
  await expect(page.getByRole('img', { name: 'Gammelt bilde fra fjøset' })).toHaveCSS('filter', 'brightness(0.38)')
  await expect(page.getByText(new RegExp(`^Bilde ${at}, 1\\smin\\sgammelt$`))).toBeVisible()
  await expectGoodPage(page)
  expect((await seen()).join()).not.toContain('amber')

  barn.wake()
  await expect(age(page)).toHaveText('1 min siden siste bilde', inTime)

  barn.age(11 * 60) // old enough for amber, but only when the receiver says so
  await expect(chip(page)).toHaveText('Ser ikke fjøset', inTime)
  barn.silence()
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(chip(page)).not.toHaveCSS('color', amber)
  await expect(age(page)).not.toHaveCSS('color', amber)

  barn.wake()
  barn.age((52 * 60 + 8) * 60 + 5)
  await expect(age(page)).toHaveText('52 t 8 min uten bilder', inTime)
  barn.silence()
  await expect(page.getByText(/^Bilde \d+\.\s\S+ \d\d:\d\d:\d\d, 52\st\sgammelt$/)).toBeVisible(inTime)
  await expectGoodPage(page) // the longest line there is
})

test('a question that fails at once leaves the page as it is for 5 seconds, and «Prøv igjen» asks at once', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(age(page)).toBeVisible()
  const nightTop = (await page.getByRole('link', { name: 'Se natta' }).boundingBox())!.y
  expect(nightTop).toBeCloseTo(407, 0)
  let failed = 0
  await page.route('**/_serverFn/**', async (route) => {
    failed ||= Date.now()
    await route.abort()
  })
  const seen = await watch(page)
  const first = page.evaluate(async () => {
    const said = () => document.querySelector('.lv-num')!.textContent!
    while (!said().endsWith('uten svar')) await new Promise(requestAnimationFrame)
    return said()
  })
  expect(await first).toBe('5 sek uten svar')
  expect(Date.now() - failed, 'counted from the first question without an answer').toBeGreaterThan(4_900)
  expect(Date.now() - failed).toBeLessThan(6_000)
  expect((await seen()).map((screen) => screen.split(' | ')[0])).toEqual(['Kameraet sender', 'Vet ikke'])

  const retry = again(page)
  await expect(retry).toHaveText('Prøv igjen')
  const [button, night] = [(await retry.boundingBox())!, (await page.getByRole('link', { name: 'Se natta' }).boundingBox())!]
  expect(button).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 56 })
  expect(night.y, 'where it stands with an answer too').toBe(nightTop)
  expect(button.y - night.y - night.height).toBeCloseTo(16)
  await page.waitForRequest('**/_serverFn/**') // so the next one the page sends by itself is 5 seconds away
  await page.waitForTimeout(300)
  const busyFor = retry.evaluate(async (button) => {
    const until = async (words: string) => {
      while (button.textContent !== words) await new Promise(requestAnimationFrame)
      return performance.now()
    }
    const from = await until('Prøver')
    await new Promise((done) => setTimeout(done, 200)) // the colour takes 120 ms
    const looks = `${button.getAttribute('aria-disabled')} ${getComputedStyle(button).backgroundColor}`
    return { looks, ms: (await until('Prøv igjen')) - from }
  })
  const asked = page.waitForRequest('**/_serverFn/**', { timeout: 1_000 })
  await retry.tap()
  await asked
  await expect(retry).toHaveText('Prøv igjen')
  const busy = await busyFor
  expect(busy.looks).toBe('true rgb(58, 68, 59)')
  expect(busy.ms, 'long enough to be read').toBeGreaterThan(550)

  await page.unroute('**/_serverFn/**')
  await retry.tap()
  await expect(age(page)).toHaveText(/siden siste bilde$/, { timeout: 1_000 })
})

test('a download that stalls for 5 seconds is no answer either, with and without an earlier picture, and is started again', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const stall = () => page.route('**/bilde/**', () => {}) // never gets an answer
  await stall()
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Henter siste bilde' })).toBeVisible()
  await expect(noAnswer(page)).toBeVisible({ timeout: 5_500 })
  await expect(page.locator('.no-picture')).toBeVisible()
  await expectGoodPage(page)
  await page.unroute('**/bilde/**')
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)

  const at = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  await stall()
  await barn.upload(page, '#543')
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(page.getByText(new RegExp(`^Bilde ${at}, \\d+\\ssek\\sgammelt$`))).toBeVisible()
  await page.waitForTimeout(6_000)
  await expect(noAnswer(page), 'the receiver’s answers do not hide that the picture never comes').toBeVisible()
  await page.unroute('**/bilde/**')
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)
})

/** Makes the link so slow that a picture of this size takes this many seconds. */
async function slowLink(page: Page, size: number, seconds: number) {
  const network = await page.context().newCDPSession(page)
  await network.send('Network.enable')
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: size / seconds, uploadThroughput: -1 })
}

test('a picture on its way over a slow link is contact, also after a question that failed', async ({ page, barn }) => {
  test.setTimeout(90_000)
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(chip(page)).toHaveText('Kameraet sender')
  const seen = await watch(page)
  const asked = page.waitForRequest('**/bilde/**')
  const second = await barn.upload(page, '#543')
  await slowLink(page, second.length, 15)
  await asked
  let failed = 0
  await page.route('**/_serverFn/**', (route) => (failed++ ? route.continue() : route.abort()))
  await expect.poll(async () => (await shownBytes(page)).equals(second), { timeout: 25_000 }).toBe(true)
  expect(failed).toBeGreaterThan(1)
  expect((await seen()).join('\n')).not.toContain('Vet ikke')

  await page.unroute('**/_serverFn/**')
  await page.route('**/_serverFn/**', (route) => route.abort())
  const third = await barn.upload(page, '#354')
  await expect(noAnswer(page)).toBeVisible(inTime)
  await page.unroute('**/_serverFn/**')
  await expect(noAnswer(page), 'the receiver answers again').toHaveCount(0, { timeout: 10_000 })
  expect((await shownBytes(page)).equals(second), 'before the picture is here').toBe(true)
  await expect.poll(async () => (await shownBytes(page)).equals(third), { timeout: 25_000 }).toBe(true)
})

test('an answer and a picture that each take 3 seconds are not a stall: the picture is fetched once and shown', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  let downloads = 0
  for (const address of ['**/_serverFn/**', '**/bilde/**']) {
    await page.route(address, async (route) => {
      if (address.includes('bilde')) downloads++
      await new Promise((resolve) => setTimeout(resolve, 3_000))
      await route.continue().catch(() => {}) // the page may have given it up
    })
  }
  await page.goto(barn.url)
  const seen = await watch(page)
  await expect(chip(page)).toHaveText('Kameraet sender', { timeout: 10_000 })
  expect(downloads).toBe(1)
  expect((await seen()).join('\n')).not.toContain('Vet ikke')
})

test('a download that stops halfway is no answer, counted from the last that came', async ({ page, barn }) => {
  await page.addInitScript(() => {
    const real = window.fetch
    window.fetch = async (address, options) => {
      if (!String(address).startsWith('/bilde/')) return real(address, options)
      return new Response(new ReadableStream({
        async start(sender) {
          options!.signal!.addEventListener('abort', () => sender.error(new Error('aborted')))
          await new Promise((resolve) => setTimeout(resolve, 3_000))
          sender.enqueue(new Uint8Array(9))
          ;(window as any).came_ = Date.now()
        },
      }))
    }
  })
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(noAnswer(page)).toBeVisible(inTime)
  const quiet = await page.evaluate(() => Date.now() - (window as any).came_)
  expect(quiet).toBeGreaterThan(4_900)
  expect(quiet).toBeLessThan(6_000)
  await expect(age(page)).toHaveText('5 sek uten svar')
})

test('a picture that can’t be drawn goes on reading as no contact, and one the browser never finishes drawing is fetched again', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    const real = HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode = function () {
      return (window as any).stuck_-- > 0 ? new Promise(() => {}) : real.call(this)
    }
  })
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(chip(page)).toHaveText('Kameraet sender')
  await page.route('**/bilde/**', (route) => route.fulfill({ contentType: 'image/jpeg', body: 'not a picture' }))
  await barn.upload(page, '#543')
  await expect(age(page), 'each new try does not start the count over').toHaveText(/^1\d sek uten svar$/, { timeout: 25_000 })

  await page.unroute('**/bilde/**')
  await page.evaluate(() => ((window as any).stuck_ = 1))
  await expect.poll(() => page.evaluate(() => (window as any).stuck_), inTime).toBe(0)
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)
})

test('taken up after two hours the page fetches, over a dimmed picture, and does not say what it knew or count the sleep', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    const right = Date.now
    Date.now = () => right() + ((window as any).slept_ ?? 0)
  })
  /** The phone's clock moves and the page is visible again, in one step. */
  const sleep = (ms: number) =>
    page.evaluate((ms) => {
      ;(window as any).slept_ = ms
      document.dispatchEvent(new Event('visibilitychange'))
    }, ms)
  await barn.upload(page, '#345')
  barn.age(3 * 60 * 60)
  await page.goto(barn.url)
  await expect(chip(page)).toHaveText('Ser ikke fjøset')
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  await page.route('**/_serverFn/**', (route) => route.abort())
  await expect(noAnswer(page)).toBeVisible(inTime)

  await page.unroute('**/_serverFn/**')
  await page.route('**/_serverFn/**', () => {}) // no answer yet
  await barn.upload(page, '#543')
  await sleep(2 * 60 * 60 * 1000)
  const fetching = page.getByRole('heading', { name: 'Henter siste bilde' })
  await expect(fetching).toBeVisible()
  const seen = await watch(page)
  await expect(page.getByRole('img', { name: 'Gammelt bilde fra fjøset' })).toHaveCSS('filter', 'brightness(0.38)')
  await expect(page.getByText(/^Gammelt bilde, /)).toBeVisible()
  await expect(chip(page)).toBeEmpty()
  await expect(again(page)).toHaveCount(0)
  await expectGoodPage(page)
  await expect(age(page)).toHaveText('5 sek uten svar', inTime) // from the first question after the sleep

  // Again, and now the answer comes before the picture it tells about.
  await page.unroute('**/_serverFn/**')
  const answered = page.waitForResponse('**/_serverFn/**')
  await sleep(4 * 60 * 60 * 1000)
  await answered
  await page.waitForTimeout(500)
  await expect(fetching).toBeVisible()
  expect((await seen()).map((screen) => screen.split(' | ').slice(0, 2).join())).toEqual([',Henter siste bilde', 'Vet ikke,N sek uten svar'])
  answer()
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)

  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.evaluate(() => ((window as any).slept_ = 0)) // a clock set back is no answer either
  await expect(chip(page)).not.toHaveText('Kameraet sender', { timeout: 1_000 })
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

test('a phone whose clock is an hour wrong shows the same age', async ({ page, barn, browser, context: letIn }) => {
  await barn.upload(page, '#345')
  barn.age(4 * 60 + 20)
  for (const wrong of [0, 3_600_000, -3_600_000]) {
    const context = await browser.newContext({ storageState: await letIn.storageState() })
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
  for (const part of [chip(page), page.getByRole('img'), age(page), page.getByText(/^Kom /), page.getByText('Grense 10 min')]) {
    await expect(part).toBeInViewport({ ratio: 1 })
  }

  barn.silence()
  for (const part of [noAnswer(page), again(page), age(page), page.getByRole('img')]) await expect(part).toBeInViewport({ ratio: 1, ...inTime })
  const below = await again(page).evaluate((button) => document.documentElement.scrollHeight - button.getBoundingClientRect().bottom - scrollY)
  expect(below, 'room for the focus ring under the button').toBeGreaterThanOrEqual(16)
  barn.wake()

  await page.setViewportSize({ width: 422, height: 195 }) // the same phone with everything at 200 %
  expect((await page.locator('.lv-shot').boundingBox())!.height, 'the picture is still a picture').toBeGreaterThanOrEqual(140)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(422)
})

/** Where the ways out of the page stand on small and larger phones, and with everything at 200 % (195). The first two have the browser's bars: not everything fits, so the page scrolls. */
async function places(page: Page, onItsSide: boolean) {
  const found = []
  for (const [width, height] of [[195, 422], [220, 844], [240, 844], [276, 844], [280, 844], [375, 553], [320, 568], [320, 844], [360, 844], [389, 844], [390, 664], [390, 844], [430, 844]]) {
    await page.setViewportSize({ width, height })
    const [night, marks, numbers] = await Promise.all(['Se natta', 'Merkinger', 'Tall for 7 dager'].map(async (name) => (await page.getByRole('link', { name }).boundingBox())!))
    const stacked = width <= 250
    const half = stacked ? width - 2 * 16 : (width - 2 * 16 - 8) / 2
    expect(night).toMatchObject({ x: 16, width: half, height: 56 })
    expect(marks).toMatchObject({ x: stacked ? 16 : 16 + half + 8, width: half, height: 56 })
    expect(marks.y - night.y).toBeCloseTo(stacked ? 64 : 0)
    expect(numbers).toMatchObject({ x: 0, width, height: 56 })
    if (width === 390) {
      expect(night.y).toBeCloseTo(407, 0)
      expect(numbers.y).toBeCloseTo(571, 0)
      expect(marks.y + marks.height, 'above the two marks, without scrolling').toBeLessThanOrEqual(height - 80)
    }
    found.push({ width, height, night: night.y, marks: marks.y, numbers: numbers.y })
  }
  await page.setViewportSize({ width: 844, height: 390 }) // with the picture beside them
  if (onItsSide) found.push(await page.locator('.barn a').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON())))
  return found
}

// The words are as long as they get in September, 1008 hours is six weeks, and 120 hours in December is what #117 saw. The receiver's clock is set, so the day the test runs does not matter.
for (const [now, minutes, said] of [
  ['2026-04-28T18:09:30Z', 38, '38 min'],
  ['2026-09-30T18:09:30Z', 52 * 60 + 48, '52 t 48 min'],
  ['2026-12-28T18:09:30Z', 120 * 60 + 48, '120 t 48 min'],
  ['2026-09-30T18:09:30Z', 200 * 60 + 48, '200 t 48 min'],
  ['2026-11-10T18:09:30Z', 1008 * 60 + 48, '1008 t 48 min'],
] as const) {
  test(`«Se natta», «Merkinger» and «Tall for 7 dager» stand still with a new picture, one ${said} old and no answer, and «Prøv igjen» fits between`, async ({ page, barn }) => {
    test.setTimeout(60_000)
    barn.setClock(now)
    await barn.upload(page, '#345')
    await page.goto(barn.url)
    await expect(age(page)).toContainText('siden siste bilde')
    const onItsSide = minutes < 1000 * 60 // there four digits take one line more than there is room for
    const withPicture = await places(page, onItsSide)
    barn.age(minutes * 60 + 5)
    await expect(age(page)).toHaveText(`${said} uten bilder`, inTime)
    expect(await places(page, onItsSide), 'with an answer').toEqual(withPicture)
    barn.silence()
    await expect(noAnswer(page)).toBeVisible(inTime)
    expect(await places(page, onItsSide), 'without an answer').toEqual(withPicture)
    if (onItsSide) {
      await page.setViewportSize({ width: 844, height: 390 })
      const retry = (await page.getByRole('button', { name: 'Prøv igjen' }).boundingBox())!
      expect(retry.y + retry.height, '«Prøv igjen» is above the two marks without scrolling').toBeLessThanOrEqual(318)
    }
    await page.setViewportSize({ width: 430, height: 844 })
    const [night, button] = [(await page.getByRole('link', { name: 'Se natta' }).boundingBox())!, (await page.getByRole('button', { name: 'Prøv igjen' }).boundingBox())!]
    expect(button.y - night.y - 56).toBeCloseTo(16)
  })
}

test('leaving Fjøset lets its picture go, so a night of going back and forth does not fill the phone', async ({ page, barn }) => {
  await page.goto(barn.url)
  await barn.upload(page, '#345')
  await expect(age(page)).toBeVisible(inTime)
  const src = (await page.getByRole('img').getAttribute('src'))!
  await page.getByRole('link', { name: 'Se natta' }).tap()
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeVisible()
  expect(await page.evaluate((src) => fetch(src).then(() => 'still there', () => 'gone'), src)).toBe('gone')
})

test('a wrong address answers in Norwegian', async ({ page, barn }) => {
  expect((await page.goto(`${barn.url}finnes-ikke`))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
  await expectGoodPage(page)
})
