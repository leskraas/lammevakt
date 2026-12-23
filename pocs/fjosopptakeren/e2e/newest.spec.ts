import { expect } from '@playwright/test'
import { expectGoodPage, KEY, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

test('a picture the camera sends by FTP is on the phone when the page is opened, with the time it came', async ({ page, barn }) => {
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(Promise.all([answer.text(), answer.allHeaders()]).then((sent) => JSON.stringify(sent))))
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
  }

  const asked = page.waitForRequest('**/bilde/**')
  await page.goto(barn.url)
  await asked
  await expectFetching()

  fail()
  await page.waitForLoadState('networkidle')
  await expectFetching()
})

test('a wrong address answers in Norwegian', async ({ page, barn }) => {
  expect((await page.goto(`${barn.url}finnes-ikke`))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
  await expectGoodPage(page)
})
