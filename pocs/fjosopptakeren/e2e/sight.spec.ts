import { expect, type Page } from '@playwright/test'
import { asksFor, expectGoodPage, recorded, test, type Barn } from './barn'

const CLAUDE_KEY = 'made-up-claude-key'
const BOTH = { ANTHROPIC_API_KEY: ` ${CLAUDE_KEY}\n`, CLAUDE_SEES_BARN: 'yes' }
test.use({ claudeSettings: BOTH })

const inTime = { timeout: 15_000 }
const sees = (page: Page) => page.locator('#sees')
const status = (page: Page) => page.getByRole('main').getByRole('status').first()
const picture = (page: Page) => page.getByRole('img', { name: /bilde fra fjøset/ })
const notRight = (page: Page) => page.getByRole('button', { name: 'Stemmer ikke' })
const done = (page: Page) => page.getByRole('link', { name: 'Ferdig' })

/** Where the picture and the two ways on stand. With the text at 200 % (195) the page scrolls, and only the picture stands. */
async function tops(page: Page) {
  const found: number[] = []
  for (const width of [195, 260, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const parts = [page.locator('.lv-shot'), ...(width > 280 ? ['Let etter kameraet', 'Bruk en PC'].map((name) => page.locator('.lv-foot').getByText(name)) : [])]
    for (const part of parts) found.push(...await part.evaluate((part) => [part.getBoundingClientRect().top, part.getBoundingClientRect().height]))
  }
  return found
}

async function open(page: Page, barn: Barn) {
  await page.goto(`${barn.url}kamera`)
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.')
}

test('the same status in «Bruk en PC» asks Claude nothing, and offers no «Ferdig»', async ({ page, barn }) => {
  await page.goto(`${barn.url}kamera/pc?steg=5`)
  await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.')
  await barn.upload(page, '#345')
  await expect(status(page)).toHaveText(/^Første bilde er kommet\./, inTime)
  await page.waitForTimeout(2_000)
  expect(barn.claude.asked).toEqual([])
  await expect(page.locator('#sees')).toHaveCount(0)
  await expect(done(page)).toHaveCount(0)
})

test('the first picture shows at once, then Claude says how many ewes it sees and which side of the pen is outside, and nothing moves', async ({ page, barn }) => {
  test.setTimeout(90_000)
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text().catch(() => '')))
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  barn.claude.answer = () => held.then(() => ({ body: recorded({ ewes: 4, outside: 'right' }) }))
  await open(page, barn)
  await expect(sees(page)).toHaveText('')
  const sent = await barn.upload(page, '#345')
  await expect(picture(page)).toBeVisible(inTime)
  await expect(status(page)).toHaveText(/^Første bilde er kommet\./)
  await expect(sees(page)).toHaveText('Ser etter dyr')
  await expect(notRight(page)).toHaveCount(0)
  await expectGoodPage(page)
  const before = await tops(page)

  answer()
  await expect(sees(page).locator('p')).toHaveText(['Jeg ser fire søyer', 'Høyre side av bingen ser ut til å være utenfor bildet'])
  await expect(sees(page).locator('b'), 'what it sees stands out').toHaveText('Jeg ser fire søyer')
  await expect(sees(page).locator('b')).toHaveCSS('font-size', '17px')
  expect(Number(await sees(page).locator('b').evaluate((words) => getComputedStyle(words).fontWeight))).toBeGreaterThanOrEqual(600)
  expect(await tops(page)).toEqual(before)
  await expectGoodPage(page)

  expect(barn.claude.asked).toHaveLength(1)
  const [{ path, headers, body }] = barn.claude.asked
  expect([path, headers['x-api-key'], body.model]).toEqual(['/v1/messages', CLAUDE_KEY, 'claude-haiku-5-5'])
  expect(body.output_config.format.schema.properties.outside.enum).toEqual(['left', 'right', 'near', 'far', 'none', 'unsure'])
  expect(Buffer.from(body.messages[0].content[0].source.data, 'base64').equals(sent), 'the picture from the receiver').toBe(true)
  expect((await Promise.all(answers)).join() + barn.log(), 'the key is in the log or the browser').not.toContain(CLAUDE_KEY)

  await expect(page.locator('.lv-main'), 'one light button per screen').toHaveText('Ferdig')

  await done(page).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeVisible()
})

for (const [name, claudeSettings] of [['', BOTH], [' without Claude', {}]] as const) {
  test.describe(() => {
    test.use({ claudeSettings })
    test(`after the first picture${name} no message moves «Let etter kameraet» or «Bruk en PC»`, async ({ page, barn }) => {
      test.setTimeout(60_000)
      barn.claude.answer = () => ({ body: recorded({ ewes: 4, outside: 'near' }) })
      const places = async () => {
        const found: number[] = []
        for (const width of [281, 320, 390, 430]) {
          await page.setViewportSize({ width, height: 667 })
          for (const name of ['Let etter kameraet', 'Bruk en PC']) found.push((await page.locator('.lv-foot').getByText(name).boundingBox())!.y)
        }
        return found
      }
      await open(page, barn)
      await barn.upload(page, '#345')
      await expect(done(page)).toBeVisible(inTime)
      if (!name) await expect(notRight(page)).toBeVisible(inTime)
      const before = await places()
      expect(before).toHaveLength(8)
      barn.sendToFullDisk(await barn.draw(page, '#543')) // the longest message
      await expect(page.locator('.lv-later')).toBeVisible(inTime)
      expect(await places(), 'with the longest message').toEqual(before)
      barn.silence()
      await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible({ timeout: 20_000 })
      expect(await places(), 'without contact').toEqual(before)
    })
  })
}

test('each answer has its sentence, a new picture gets its own, and one that is not sure never has a number', async ({ page, barn }) => {
  test.setTimeout(120_000)
  await open(page, barn)
  let before: number[] | undefined
  const cases: [unknown, string[], boolean][] = [
    [{ ewes: 1, outside: 'none' }, ['Jeg ser én søye'], true],
    [{ ewes: 13, outside: 'unsure' }, ['Jeg ser 13 søyer'], true],
    [{ ewes: 0, outside: 'near' }, ['Jeg ser ingen søyer i dette bildet', 'Den nærmeste delen av bingen ser ut til å være utenfor bildet'], true],
    [{ ewes: 'unsure', outside: 'left' }, ['Jeg er usikker på hva jeg ser'], false],
  ]
  for (const [answer, says, canBeWrong] of cases) {
    barn.claude.answer = () => ({ body: recorded(answer) })
    await barn.upload(page, '#345')
    await expect(sees(page).locator('p')).toHaveText(says, inTime)
    await expect(notRight(page)).toHaveCount(canBeWrong ? 1 : 0)
    expect(await tops(page), says[0]).toEqual((before ??= await tops(page)))
  }
  expect(barn.claude.asked).toHaveLength(cases.length)
})

test('pictures that come faster than Claude answers: the words and «Stemmer ikke» stay until the next answer, and each picture is asked about once', async ({ page, barn }) => {
  test.setTimeout(120_000)
  const answers: ((ewes: number | 'down') => void)[] = []
  barn.claude.answer = () => new Promise((resolve) => answers.push((ewes) =>
    resolve(ewes === 'down' ? { status: 529, body: {} } : { body: recorded({ ewes, outside: 'none' }) })))
  await open(page, barn)
  const uploadNext = async () => {
    const asked = answers.length
    await barn.upload(page, '#345')
    await expect.poll(() => answers.length, inTime).toBe(asked + 1)
  }
  await uploadNext()
  await uploadNext()
  await expect(sees(page)).toHaveText('Ser etter dyr')
  answers[0](4)
  await expect(sees(page)).toHaveText('Jeg ser fire søyer')
  await notRight(page).focus()
  await uploadNext()
  await expect(sees(page)).toHaveText('Jeg ser fire søyer')
  await expect(notRight(page)).toBeFocused()
  answers[2](5)
  await expect(sees(page)).toHaveText('Jeg ser fem søyer')
  answers[1](3) // about an older picture than the words are
  await page.waitForTimeout(1_000)
  await expect(sees(page)).toHaveText('Jeg ser fem søyer')
  await uploadNext()
  answers[3]('down')
  await expect(sees(page)).toHaveText('')
  await expect(notRight(page)).toHaveCount(0)
  expect(answers).toHaveLength(4)
})

test('the words do not outlive their picture: they go when it is old, and do not stand under one that comes long after', async ({ page, barn }) => {
  test.setTimeout(60_000)
  const at = (time: string) => barn.setClock(`2027-04-07T${time}+00:00`)
  at('11:00:00')
  barn.claude.answer = () => ({ body: recorded({ ewes: 4, outside: 'none' }) })
  await open(page, barn)
  await barn.upload(page, '#345')
  await expect(notRight(page)).toBeVisible(inTime)
  const before = await tops(page)
  at('11:11:00')
  await expect(page.getByText(/^Gammelt bilde/)).toBeVisible(inTime)
  await expect(sees(page)).toHaveText('')
  await expect(notRight(page)).toHaveCount(0)
  expect(await tops(page)).toEqual(before)

  barn.claude.answer = () => new Promise(() => {})
  await barn.upload(page, '#543')
  await expect(status(page)).toHaveText(/^Nytt bilde er kommet\./, inTime)
  await expect(sees(page)).toHaveText('Ser etter dyr')
  await expect(notRight(page)).toHaveCount(0)
})

test('«Stemmer ikke» takes the sentence away and asks the farmer to look, and neither a tap nor a new picture sends anything', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.claude.answer = () => ({ body: recorded({ ewes: 4, outside: 'none' }) })
  await open(page, barn)
  await barn.upload(page, '#345')
  await expect(notRight(page)).toBeVisible(inTime)
  const before = await tops(page)
  const posts: string[] = []
  page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
  await notRight(page).tap()
  await expect(sees(page)).toHaveText('Se selv: Er hele bingen i bildet?')
  await expect(notRight(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(await tops(page)).toEqual(before)
  await expectGoodPage(page)

  await barn.upload(page, '#543')
  await expect(status(page)).toHaveText(/^Nytt bilde er kommet\./, inTime)
  await expect(sees(page)).toHaveText('Se selv: Er hele bingen i bildet?')
  expect([posts, barn.claude.asked.length]).toEqual([[], 1])
})

test('one question for a picture, none for one from before the page was opened, and none from «Fjøset» or «Natta»', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.claude.answer = () => ({ body: recorded({ ewes: 2, outside: 'none' }) })
  await barn.upload(page, '#345')
  await page.waitForTimeout(1_500) // the receiver's clock is heard in whole seconds
  await page.goto(`${barn.url}kamera`)
  await expect(status(page)).toHaveText(/^Siste bilde kom/)
  const questions = asksFor(page, '/_serverFn/')
  await barn.upload(page, '#543')
  await expect(sees(page)).toHaveText('Jeg ser to søyer', inTime)
  await page.waitForTimeout(6_000)
  expect(barn.claude.asked).toHaveLength(1)
  expect(new Set(questions).size).toBe(2)
  await done(page).tap()
  await expect(picture(page)).toBeVisible()
  await barn.upload(page, '#654')
  await page.waitForTimeout(6_000)
  await page.getByRole('link', { name: 'Natta' }).tap()
  await expect(page.getByRole('heading', { name: 'Natta', exact: true })).toBeVisible()
  expect(barn.claude.asked).toHaveLength(1)
})

const alone = async (page: Page) => {
  await expect(picture(page)).toBeVisible(inTime)
  await expect(status(page)).toHaveText(/bilde er kommet/)
  await expect(sees(page)).toHaveText('')
  await expect(notRight(page)).toHaveCount(0)
  await expect(page.locator('.lv-later')).toHaveCount(0)
  await expect(done(page)).toBeVisible()
}

for (const [name, claudeSettings, says] of [
  ['the key', { CLAUDE_SEES_BARN: 'yes' }, 'ANTHROPIC_API_KEY is not set to a key\n'],
  ['the yes to pictures from the farm', { ANTHROPIC_API_KEY: CLAUDE_KEY, CLAUDE_SEES_BARN: 'nei-takk' }, 'CLAUDE_SEES_BARN is not «yes»\n'],
  ['both', {}, 'ANTHROPIC_API_KEY is not set to a key, and CLAUDE_SEES_BARN is not «yes»\n'],
] as const) {
  test.describe(() => {
    test.use({ claudeSettings })
    test(`without ${name} no words show, nothing is sent to Claude, and the log says what is missing`, async ({ page, barn }) => {
      const posts: string[] = []
      page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
      await open(page, barn)
      // Also words that are there for a moment only.
      await page.evaluate(() => new MutationObserver(() => {
        if (document.getElementById('sees')?.textContent) document.title = 'words'
      }).observe(document.body, { subtree: true, childList: true, characterData: true }))
      await barn.upload(page, '#345')
      await expect.poll(barn.log, inTime).toContain(`Claude is not asked: ${says}`)
      await alone(page)
      await expect(page).not.toHaveTitle('words')
      await page.waitForTimeout(6_000) // the page asks for the newest picture once more
      expect([posts, barn.claude.asked]).toEqual([[], []])
      expect(barn.log().match(/Claude is not asked/g), 'said once, not for each question').toHaveLength(1)
      for (const value of [CLAUDE_KEY, 'nei-takk']) expect(barn.log()).not.toContain(value)
    })
  })
}

test('when Claude is down or answers something else than asked, the picture stands alone', async ({ page, barn }) => {
  test.setTimeout(120_000)
  await open(page, barn)
  const overloaded = barn.claude.answer
  const answers: Barn['claude']['answer'][] = [
    overloaded,
    () => ({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: `You have reached your specified API usage limits, ${CLAUDE_KEY}` } } }),
    () => ({ body: '<html>not the API</html>' }),
    () => ({ body: recorded('Jeg ser fire søyer') }),
    () => ({ body: recorded({ ewes: 4, outside: 'over there' }) }),
    () => ({ body: recorded({ ewes: -1, outside: 'none' }) }),
    () => ({ body: recorded({ ewes: 4, outside: 'none' }, 'max_tokens') }),
  ]
  for (const [i, answer] of answers.entries()) {
    barn.claude.answer = answer
    await barn.upload(page, '#345')
    await expect.poll(() => barn.log().match(/No answer from Claude/g)?.length, inTime).toBe(i + 1)
    await alone(page)
  }
  await expectGoodPage(page)
  expect(barn.log()).toContain('error 529 overloaded_error')
  expect(barn.log()).toContain('error 400 invalid_request_error, a spending limit in the Claude Console is used up')
  for (const value of [CLAUDE_KEY, 'fire søyer', 'not the API']) expect(barn.log()).not.toContain(value)
})

test('when Claude has not answered in 10 seconds, the words go and the picture stands alone', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.claude.answer = () => new Promise(() => {})
  await open(page, barn)
  await barn.upload(page, '#345')
  await expect(sees(page)).toHaveText('Ser etter dyr', inTime)
  await page.waitForTimeout(8_000)
  await expect(sees(page)).toHaveText('Ser etter dyr')
  await expect(sees(page)).toHaveText('', { timeout: 4_000 })
  await alone(page)
  expect(barn.log()).toContain('No answer from Claude: TimeoutError')
})
