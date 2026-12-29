import { expect, type Locator, type Page } from '@playwright/test'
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
  await expect(fetching(page)).toBeVisible()
  await expect(page.locator('.lv-waits')).toBeVisible()
  await expect(page.locator('meta[name=viewport]')).not.toHaveAttribute('content', /user-scalable|maximum-scale/) // pinch zoom stays on
  await expectGoodPage(page)
  await expect(hours(page)).toBeEmpty() // its place, and nothing claimed

  letThrough()
  await expect(nothing(page)).toBeVisible()
  await expect(chip(page)).toBeEmpty()
  await expect(page.getByText('Det tar noen minutter i fjøset, med kameraet på.')).toBeVisible()
  await expect(page.locator('.lv-none')).toHaveText('Ingen bilder ennå')
  expect(await page.locator('.lv-none').evaluate((frame) => getComputedStyle(frame).borderStyle)).toBe('dashed')
  await expect(page.getByRole('link', { name: 'Koble til kameraet' })).toHaveAttribute('href', '/kamera')
  await expect(picture(page)).toHaveCount(0)
  await expectGoodPage(page)

  await barn.upload(page, '#543')
  const sent = await barn.upload(page, '#345')
  await Promise.all(answers) // a reload drops the bodies not read yet
  await page.reload()
  const came = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  const img = page.getByRole('img', { name: `Siste bilde fra fjøset, ${came.slice(0, 5)}`, exact: true })
  await expect(img).toHaveJSProperty('naturalHeight', 960)
  await expect(img).toHaveCSS('object-fit', 'contain') // a 4:3 picture in the 16:9 box, whole
  expect(await shownBytes(page)).toEqual(sent)
  await expectGoodPage(page)

  expect(await page.evaluate(async () => (await fetch('/bilde/unknown')).status)).toBe(502)
  await expect.poll(barn.log).toContain('The receiver answered 404')
  expect(barn.log()).not.toContain(KEY)
  const all = (await Promise.all(answers)).join()
  expect(all.includes('Kameraet er ikke koblet til.'), 'the scripts were read too').toBe(true)
  for (const secret of [KEY, CODE]) expect(all.includes(secret), 'a secret was sent to the browser').toBe(false)
})

test('nothing moves when the picture and the hours come, also in an app that is opened anew', async ({ page, barn }) => {
  await barn.upload(page, '#345') // 4:3, and the place is 16:9 until the first one has been seen
  await page.goto(barn.url)
  await expect(picture(page)).toBeVisible()
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', (route) => held.then(() => route.continue()))
  const places = async () => {
    const all = []
    for (const [width, height] of [[195, 844], [320, 844], [390, 664], [390, 844], [844, 390], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      all.push(await page.locator('.lv-shot, .lv-strip, .lv-marks').evaluateAll((all) => all.map((one) => ({ is: one.className.split(' ')[0], ...one.getBoundingClientRect().toJSON() }))))
    }
    return all
  }
  await page.reload()
  await expect(fetching(page)).toBeVisible()
  await expect(page.getByRole('link', { name: 'får ingen varsler' })).toBeVisible()
  const before = await places()
  letThrough()
  await expect(picture(page)).toBeVisible()
  await expect(hours(page)).toContainText('nå')
  const after = await places()
  for (const [i, all] of before.entries()) expect(after[i]).toEqual(all)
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
    await expect(fetching(page)).toBeVisible()
    await expect(page.locator('.lv-waits')).toBeVisible()
    await expect(picture(page)).toHaveCount(0)
    await expect(age(page)).toHaveCount(0)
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

const chip = (page: Page) => page.getByRole('banner').getByRole('status')
/** Said once: over the picture's place until there is one, and then under it. */
const fetching = (page: Page) => page.getByText('Henter siste bilde', { exact: true })
const picture = (page: Page) => page.getByRole('img', { name: /bilde fra fjøset/i }) // not the strip of hours
const nothing = (page: Page) => page.getByRole('heading', { name: 'Kameraet er ikke koblet til.' })
const again = (page: Page) => page.getByRole('button', { name: /^Prøv/ })
const age = (page: Page) => page.locator('.lv-num')
/** The card with the last eight hours. */
const hours = (page: Page) => page.locator('.lv-strip')
const top = (one: Locator) => one.evaluate((one) => one.getBoundingClientRect().top)
const amber = 'rgb(255, 180, 61)'
/** A new picture has 15 seconds to show. */
const inTime = { timeout: 15_000 }

test('the age goes on counting, and from 1 minute the page no longer says that the camera sends', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  barn.age(52)
  await page.goto(barn.url)
  await expect(age(page)).toHaveText(/^5\d sek siden siste bilde$/)
  await expect(chip(page)).toHaveText('Kameraet sender')
  const counted = await page.evaluate(async () => {
    const seen = new Set<string>()
    while (!seen.has('1 min uten bilder')) {
      seen.add(document.querySelector('.lv-num')!.textContent!)
      await new Promise(requestAnimationFrame)
    }
    return [...seen]
  })
  expect(counted.slice(-5), 'every second, though the page asks only every fifth').toEqual([56, 57, 58, 59].map((n) => `${n} sek siden siste bilde`).concat('1 min uten bilder'))
  await expect(chip(page)).toHaveText('Ser ikke fjøset')

  barn.age(4 * 60 + 5)
  await expect(age(page)).toHaveText('4 min uten bilder', inTime)
  await expect(chip(page), 'amber waits for the limit').not.toHaveCSS('color', amber)
  await expectGoodPage(page)

  barn.age((52 * 60 + 8) * 60 + 5)
  await expect(age(page)).toHaveText('52 t 8 min uten bilder', inTime)
  await expectGoodPage(page)
  await page.setViewportSize({ width: 320, height: 844 })
  expect((await age(page).boundingBox())!.height, 'one line, so the hours stay where they are').toBeLessThan(54)
  await page.setViewportSize({ width: 390, height: 844 })

  barn.age(2 * 60 * 60 + 5)
  await expect(age(page)).toHaveText('2 t uten bilder', inTime)

  barn.age(-20) // the receiver's clock was set back after the picture came
  await expect(age(page)).toHaveText('0 sek siden siste bilde', inTime)
})

/** Everything the strip has said, frame by frame, from now on. */
async function wordsOfStrip(page: Page) {
  await page.evaluate(() => {
    const said = ((window as any).said_ = new Set<string>())
    const look = () => {
      said.add(document.querySelector('.lv-strip b')?.textContent ?? '')
      requestAnimationFrame(look)
    }
    look()
  })
  return () => page.evaluate(() => [...(window as any).said_] as string[])
}

test('when the pictures come back, «Fjøset» tells of the gap at once, and never that there was none', async ({ page, barn }) => {
  barn.setClock('2027-04-07T01:20:00Z')
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(hours(page)).toContainText('Ingen hull over 10 min', inTime)
  barn.setClock('2027-04-07T01:32:00Z')
  await expect(age(page)).toHaveText('12 min uten bilder', inTime)
  await expect(hours(page)).toContainText('Ikke varslet på denne PC-en')
  const said = await wordsOfStrip(page)
  await barn.upload(page, '#543')
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)
  await expect(hours(page)).toContainText('Hull 03:20–03:32', { timeout: 1_000 })
  await page.waitForTimeout(6_000)
  expect(await said()).not.toContain('Ingen hull over 10 min')
})

test('the first picture ever does not make the hours before it look seen', async ({ page, barn }) => {
  await page.goto(barn.url)
  await expect(nothing(page)).toBeVisible()
  await barn.upload(page, '#345')
  await expect(hours(page)).toBeVisible(inTime)
  await expect(page.locator('.lv-strokes .lv-dot')).toHaveCount(47, { timeout: 1_000 })
})

for (const [minutes, before, after] of [[5, 4, 5], [20, 12, 20]]) {
  test.describe(`with alerts after ${minutes} minutes`, () => {
    test.use({ watches: true, minutes })
    test(`«Fjøset» and «Kameraet» have ${minutes} minutes as their limit too`, async ({ page, barn }) => {
      test.setTimeout(60_000)
      await barn.upload(page, '#345')
      barn.age(before * 60 + 5)
      await page.goto(barn.url)
      await expect(age(page)).toHaveText(`${before} min uten bilder`, inTime)
      await expect(page.getByText(`Grense ${minutes}\u00a0min`, { exact: true })).toBeVisible()
      await expect(chip(page)).not.toHaveCSS('color', amber)
      barn.age(after * 60 + 5)
      await expect(age(page)).toHaveText(`${after} min uten bilder`, inTime)
      await expect(chip(page)).toHaveCSS('color', amber)
      await expect(hours(page)).toContainText('Ikke varslet på denne PC-en')
      await page.goto(`${barn.url}kameraet`)
      await expect(chip(page)).toHaveCSS('color', amber, inTime)
    })
  })
}

test('a new picture takes the old one’s place by itself, together with its time and age', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  barn.age(30)
  await page.route('**/bilde/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    await route.continue()
  })
  await page.goto(barn.url)
  await expect(picture(page)).toBeVisible()
  const old = await picture(page).getAttribute('src')

  // What stands on the screen, frame by frame.
  await page.evaluate(() => {
    const frames = ((window as any).frames_ = new Set<string>())
    const look = () => {
      const img = document.querySelector<HTMLImageElement>('.lv-img')
      const drawn = img && img.complete && img.naturalWidth > 0 && img.currentSrc === img.src
      const seconds = document.querySelector('.lv-num')?.textContent ?? ''
      frames.add(JSON.stringify([drawn ? img.getAttribute('src') : 'no picture', img?.alt, parseInt(seconds) >= 30 ? 'old' : 'new']))
      requestAnimationFrame(look)
    }
    look()
  })
  const sent = await barn.upload(page, '#543')
  await expect(picture(page)).not.toHaveAttribute('src', old!, inTime)
  await page.waitForTimeout(500)

  const src = await picture(page).getAttribute('src')
  expect(await shownBytes(page)).toEqual(sent)
  const frames = await page.evaluate(() => [...(window as any).frames_].map((frame) => JSON.parse(frame)))
  const came = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' }).slice(0, 5)
  expect(frames).toEqual([[old, expect.stringMatching(/^Siste bilde/), 'old'], [src, `Siste bilde fra fjøset, ${came}`, 'new']])
})

test('a picture that takes over 5 seconds to download is fetched once and shown, while the page goes on saying what it knows', async ({ page, barn, context }) => {
  test.setTimeout(90_000)
  const downloads: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/bilde/')) downloads.push(pathname)
  })
  await page.goto(barn.url)
  await expect(nothing(page)).toBeVisible()
  const sent = await barn.upload(page, '#345')
  // Not with page.route: it turns the browser's cache off, and then the downloads can't be counted.
  const network = await context.newCDPSession(page)
  await network.send('Network.enable')
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: sent.length / 7, uploadThroughput: -1 })

  // The receiver has a picture, so the page may not say that none has come.
  await expect(fetching(page)).toBeVisible(inTime)
  await expect(picture(page)).toBeVisible(inTime)

  await page.evaluate(() => {
    const rows = ((window as any).rows_ = new Set<string>())
    const look = () => {
      rows.add(document.querySelector('.lv-num')!.textContent!.replace(/\d+/, 'N'))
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

/** Notes, frame by frame, what the page says and how it looks. `seen` gives each different screen once, with N for the numbers. */
async function watch(page: Page) {
  await page.evaluate((amber) => {
    const screens = ((window as any).screens_ = new Set<string>())
    const look = () => {
      const [chip, number, row, facts, tag, img] = ['.lv-chip', '.lv-num', '.lv-num, .lv-num-waits, .lv-body h2', '.lv-facts', '.lv-tag', '.lv-img'].map((part) => document.querySelector(part))
      const words = [chip, row, facts, tag].map((part) => part?.textContent?.replace(/\d[\d:]*/g, 'N') ?? '')
      const looks = [[chip, number].map((part) => part && getComputedStyle(part).color === amber ? 'amber' : '-'), img ? getComputedStyle(img).filter : 'no picture']
      screens.add([...words, ...looks.flat()].join(' | '))
      requestAnimationFrame(look)
    }
    look()
  }, amber)
  // After the next frame: what the test has just seen may not be noted yet.
  return () => page.evaluate(() => new Promise<string[]>((resolve) => requestAnimationFrame(() => resolve([...(window as any).screens_]))))
}

test('at 10 minutes without a picture everything turns at once: the page can’t see the barn, and since when', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await barn.upload(page, '#345')
  barn.age(590)
  await page.goto(barn.url)
  await expect(age(page)).toHaveText('9 min uten bilder')
  await expect(hours(page)).toContainText('nå')
  const buttons = await boxes(page)
  const seen = await watch(page)

  await expect(age(page)).toHaveText('10 min uten bilder', inTime)
  await page.waitForTimeout(500)
  expect(await seen()).toEqual([
    'Ser ikke fjøset | N min uten bilder | Siste bilde NGrense N min | Gammelt bilde, N | - | - | grayscale(0.7) brightness(0.5)',
    'Ser ikke fjøset | N min uten bilder | Siste bilde NGrense N min | Gammelt bilde, N | amber | amber | grayscale(0.7) brightness(0.5)',
  ])
  const at = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' }).slice(0, 5)
  await expect(page.getByText(`Siste bilde ${at}`, { exact: true })).toBeVisible()
  await expect(page.getByText(`Gammelt bilde, ${at}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: `Gammelt bilde fra fjøset, ${at}`, exact: true })).toBeVisible()
  expect(await boxes(page), 'no button has moved').toEqual(buttons)
  await expect(page.getByRole('link', { name: 'Sjekk kameraet' })).toHaveAttribute('href', '/kameraet')
  await expect(hours(page).locator('.lv-open').first(), 'the gap that goes on is open and amber').toHaveCSS('stroke', amber)
  await expectGoodPage(page)

  barn.age(19 * 60 * 60)
  await expect(age(page)).toHaveText('19 t uten bilder', inTime)
  await expect(page.locator('.lv-tag')).toHaveText(/^Gammelt bilde, \d\d:\d\d$/)
  barn.age((Date.now() - Date.parse('2026-04-18T21:04:30Z')) / 1000) // summer time in Norway: two hours ahead
  await expect(page.getByText('Siste bilde 18.\u00a0april 23:04', { exact: true })).toBeVisible(inTime)
  await expect(page.locator('.lv-tag')).toHaveText('Gammelt bilde, 18.\u00a0april 23:04')
  await expectGoodPage(page)

  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  await barn.upload(page, '#543')
  await expect(fetching(page), 'no amber once the receiver has a newer picture').toBeVisible(inTime)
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
  await expect(fetching(page)).toBeVisible()
  await expect(noAnswer(page)).toBeVisible({ timeout: 5_500 })
  await expect(chip(page)).toHaveText('Vet ikke')
  await expect(page.getByText('Ingen varsler kommer fram så lenge det varer.', { exact: true })).toBeVisible()
  await expect(page.locator('.lv-none')).toBeVisible()
  await expect(age(page)).toHaveCount(0)
  await expectGoodPage(page)

  await retry.focus()
  barn.wake()
  await expect(nothing(page)).toBeVisible(inTime)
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
  await expect(page.getByText(/^Sist kontakt \d\d:\d\d\. Ingen varsler kommer fram så lenge det varer\.$/)).toBeVisible()
  await expect(page.getByText(`Gammelt bilde, ${at.slice(0, 5)}`, { exact: true }), 'at once: nobody knows how the barn is now').toBeVisible()
  await expect(page.getByRole('img', { name: 'Gammelt bilde fra fjøset' })).toHaveCSS('filter', 'grayscale(0.7) brightness(0.5)')
  await expectGoodPage(page)
  expect((await seen()).join()).not.toContain('amber')

  barn.wake()
  await expect(age(page)).toHaveText('1 min uten bilder', inTime)

  barn.age(11 * 60) // old enough for amber, but only when the receiver says so
  await expect(chip(page)).toHaveText('Ser ikke fjøset', inTime)
  barn.silence()
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(chip(page)).not.toHaveCSS('color', amber)
  await expect(age(page)).toHaveCount(0)

  barn.wake()
  barn.age((52 * 60 + 8) * 60 + 5)
  await expect(age(page)).toHaveText('52 t 8 min uten bilder', inTime)
  barn.silence()
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(page.getByText(/^Gammelt bilde, \d+\.\s\S+ \d\d:\d\d$/)).toBeVisible()
  await expectGoodPage(page) // the longest words there are
})

test('a question that fails at once leaves the page as it is for 5 seconds, and «Prøv igjen» asks at once', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(age(page)).toBeVisible()
  await expect(hours(page)).toContainText('nå')
  const buttons = await boxes(page)
  let failed = 0
  await page.route('**/_serverFn/**', async (route) => {
    failed ||= Date.now()
    await route.abort()
  })
  const seen = await watch(page)
  await expect(noAnswer(page)).toBeVisible(inTime)
  expect(Date.now() - failed, 'counted from the first question without an answer').toBeGreaterThan(4_900)
  expect(Date.now() - failed).toBeLessThan(6_000)
  expect((await seen()).map((screen) => screen.split(' | ')[0])).toEqual(['Kameraet sender', 'Vet ikke'])

  const retry = again(page)
  await expect(retry).toHaveText('Prøv igjen')
  expect(await boxes(page), 'where they stand with an answer too').toEqual(buttons)
  const [button, marks] = [(await retry.boundingBox())!, (await page.locator('.lv-marks').boundingBox())!]
  expect(button).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 58 })
  expect(marks.y - button.y - button.height).toBeCloseTo(8)
  await page.waitForRequest('**/_serverFn/**') // so the next one the page sends by itself is 5 seconds away
  await page.waitForTimeout(300)
  const busyFor = retry.evaluate(async (button) => {
    const until = async (words: string) => {
      while (button.textContent !== words) await new Promise(requestAnimationFrame)
      return performance.now()
    }
    const from = await until('Prøver')
    const looks = `${button.getAttribute('aria-disabled')} ${getComputedStyle(button).boxShadow}`
    return { looks, ms: (await until('Prøv igjen')) - from }
  })
  const asked = page.waitForRequest('**/_serverFn/**', { timeout: 1_000 })
  await retry.tap()
  await asked
  await expect(retry).toHaveText('Prøv igjen')
  const busy = await busyFor
  expect(busy.looks).toBe('true none')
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
  await expect(fetching(page)).toBeVisible()
  await expect(noAnswer(page)).toBeVisible({ timeout: 5_500 })
  await expect(page.locator('.lv-none')).toBeVisible()
  await expectGoodPage(page)
  await page.unroute('**/bilde/**')
  await expect(chip(page)).toHaveText('Kameraet sender', inTime)

  const at = (await barn.receivedAt()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo' })
  await stall()
  await barn.upload(page, '#543')
  await expect(noAnswer(page)).toBeVisible(inTime)
  await expect(page.getByText(`Gammelt bilde, ${at.slice(0, 5)}`, { exact: true })).toBeVisible()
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
  await expect(noAnswer(page)).toBeVisible(inTime)
  await page.waitForTimeout(6_000)
  await expect(noAnswer(page), 'a new try is no contact').toBeVisible()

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
  await expect(fetching(page)).toBeVisible()
  const seen = await watch(page)
  await expect(page.getByRole('img', { name: 'Gammelt bilde fra fjøset' })).toHaveCSS('filter', 'grayscale(0.7) brightness(0.5)')
  await expect(page.getByText(/^Gammelt bilde, /)).toBeVisible()
  await expect(chip(page)).toBeEmpty()
  await expect(again(page)).toHaveCount(0)
  await expectGoodPage(page)
  await expect(noAnswer(page)).toBeVisible(inTime) // 5 seconds from the first question after the sleep

  // Again, and now the answer comes before the picture it tells about.
  await page.unroute('**/_serverFn/**')
  const answered = page.waitForResponse('**/_serverFn/**')
  await sleep(4 * 60 * 60 * 1000)
  await answered
  await page.waitForTimeout(500)
  await expect(fetching(page)).toBeVisible()
  expect((await seen()).map((screen) => screen.split(' | ').slice(0, 2).join())).toEqual([',Henter siste bilde', 'Vet ikke,Får ikke kontakt med Lammevakt.'])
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
    await expect(age(phone), `${wrong} ms wrong`).toHaveText('4 min uten bilder')
    await context.close()
  }
})

test('the open page asks every 5 seconds, fetches each picture once, and asks at once when it is visible again', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const questions: number[] = []
  const downloads: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/_serverFn/')) questions.push(Date.now()) // the hours come with the first answer
    if (pathname.startsWith('/bilde/')) downloads.push(pathname)
  })
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(picture(page)).toBeVisible()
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
  for (const part of [chip(page), picture(page), age(page), hours(page), page.getByRole('button', { name: 'Lam født nå' })]) {
    await expect(part).toBeInViewport({ ratio: 1 })
  }

  barn.silence()
  for (const part of [noAnswer(page), again(page), picture(page)]) await expect(part).toBeInViewport({ ratio: 1, ...inTime })
  barn.wake()

  await page.setViewportSize({ width: 422, height: 195 }) // the same phone with everything at 200 %
  expect((await page.locator('.lv-shot').boundingBox())!.height, 'the picture is still a picture').toBeGreaterThanOrEqual(140)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(422)
})

/** Every button above the tabs, and the tabs. */
const boxes = (page: Page) => page.locator('.lv-marks button, .lv-tabs a').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()))

/** Where the two marks and the tabs stand on small and larger phones, and on their side. With everything at 200 % (195) the page scrolls, and only the tabs stand. */
async function places(page: Page) {
  const found = []
  for (const [width, height] of [[195, 422], [220, 844], [281, 844], [320, 568], [320, 844], [360, 844], [375, 553], [390, 664], [390, 844], [430, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    const all = await boxes(page)
    const [left, right] = all
    if (width > 280) expect(right.y).toBe(left.y)
    if (width > 280) expect(right.bottom, 'on the screen without scrolling').toBeLessThan(height)
    for (const { height } of all) expect(height).toBeGreaterThanOrEqual(44)
    found.push({ width, height, all: width > 280 ? all : all.slice(2) })
  }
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
  test(`the marks and the tabs stand still with a new picture, one ${said} old and no answer`, async ({ page, barn }) => {
    test.setTimeout(60_000)
    barn.setClock(now)
    await barn.upload(page, '#345')
    await page.goto(barn.url)
    await expect(age(page)).toContainText('siden siste bilde')
    const withPicture = await places(page)
    barn.age(minutes * 60 + 5)
    await expect(age(page)).toHaveText(`${said} uten bilder`, inTime)
    expect(await places(page), 'with an answer').toEqual(withPicture)
    barn.silence()
    await expect(noAnswer(page)).toBeVisible(inTime)
    expect(await places(page), 'without an answer').toEqual(withPicture)
    await expect(again(page)).toBeInViewport({ ratio: 1 })
  })
}

test('leaving Fjøset lets its picture go, so a night of going back and forth does not fill the phone', async ({ page, barn }) => {
  await page.goto(barn.url)
  await barn.upload(page, '#345')
  await expect(age(page)).toBeVisible(inTime)
  const src = (await picture(page).getAttribute('src'))!
  await page.getByRole('link', { name: 'Natta' }).tap()
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeVisible()
  expect(await page.evaluate((src) => fetch(src).then(() => 'still there', () => 'gone'), src)).toBe('gone')
})

test('a wrong address answers in Norwegian', async ({ page, barn }) => {
  expect((await page.goto(`${barn.url}finnes-ikke`))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
  await expectGoodPage(page)
})
