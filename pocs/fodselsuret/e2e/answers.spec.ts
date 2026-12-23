import { expect, type Page, type Route } from '@playwright/test'
import { openFarm, test } from './serve'

// What the page does when an answer comes late or never, as it will in a barn.

const names = (page: Page) => page.getByRole('heading', { level: 2 })
const field = (page: Page) => page.getByLabel('Søye eller binge')
const startButton = (page: Page) => page.getByRole('button', { name: 'Fødsel i gang' })
const shownAgain = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
const calls = '**/_serverFn/**'

/** The server gets the save, but the phone never gets the answer. */
const loseAnswer = async (route: Route) => {
  if (route.request().method() === 'POST') await route.fetch()
  await route.abort()
}

test('a start whose answer is lost is one lambing, not two', async ({ page, serve }) => {
  await openFarm(page, (await serve(4116)).url)
  await expect(field(page)).toBeVisible()

  await test.step('nothing gets through: «Prøv igjen» finds the lambing that was stored', async () => {
    await page.route(calls, loseAnswer)
    await field(page).fill('Binge 3')
    await startButton(page).tap()
    await expect(page.getByRole('listitem')).toContainText('Ingen klokke går.')
    await expect(field(page)).toHaveValue('')
    await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
    await page.unroute(calls)
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: 'Prøv igjen, Binge 3' }).tap()
    await expect(page.getByRole('listitem')).toContainText('2 t igjen')
    await expect(names(page)).toHaveText(['Binge 3'])
  })

  await test.step('«Prøv igjen» whose answers are lost: the focus goes to the lambing', async () => {
    await page.route(calls, (route) => route.abort())
    await page.waitForTimeout(700)
    await field(page).fill('Binge 4')
    await startButton(page).tap()
    const again = page.getByRole('button', { name: 'Prøv igjen, Binge 4' })
    await expect(again).toBeVisible()
    await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
    await page.unroute(calls)
    await page.route(calls, (route) => (route.request().method() === 'POST' ? loseAnswer(route) : route.continue()))
    await page.waitForTimeout(700)
    await again.focus()
    await again.tap()
    const lambing = page.getByRole('listitem').filter({ hasText: 'Binge 4' })
    await expect(lambing).toContainText('2 t igjen')
    await expect(lambing).toBeFocused()
    await page.unroute(calls)
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: 'Ferdig, Binge 4' }).tap()
    await expect(names(page)).toHaveText(['Binge 3'])
  })

  await test.step('the list gets through: the lambing is there, and the field is ready for the next', async () => {
    await page.route(calls, (route) => (route.request().method() === 'POST' ? loseAnswer(route) : route.continue()))
    await page.waitForTimeout(700) // a start waits 600 ms after the last one
    await startButton(page).tap()
    await expect(names(page)).toHaveText(['Binge 3', 'Uten navn'])
    await expect(page.locator('.new')).toContainText('Uten navn')
    await page.unroute(calls)
    await page.waitForTimeout(700)
    await startButton(page).tap() // another ewe without a name is another lambing
    await expect(names(page)).toHaveText(['Binge 3', 'Uten navn', 'Uten navn'])
  })
})

test('«Ferdig» shows when it can be used, and survives a lost answer', async ({ page, serve }) => {
  await openFarm(page, (await serve(4117, { SEED: 'A:50,B:40,C:30,D:20,E:10' })).url)
  const done = (name: string) => page.getByRole('button', { name: `Ferdig, ${name}` })
  const line = (name: string) => page.getByRole('listitem').filter({ hasText: new RegExp(`^${name} ferdig \\d\\d:\\d\\d$`) })
  await expect(names(page)).toHaveText(['A', 'B', 'C', 'D', 'E'])
  await page.waitForTimeout(700) // taps on the list wait 600 ms after it changes

  await test.step('while one is saved, the others show that they wait', async () => {
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route(calls, async (route) => {
      await held
      await route.continue()
    })
    await done('A').tap()
    await expect(done('A')).toHaveAttribute('aria-busy', 'true')
    await expect(done('B')).toHaveAttribute('aria-disabled', 'true')
    await expect(done('B')).toHaveAttribute('aria-busy', 'false')
    answer()
    await expect(line('A')).toBeFocused()
    await expect(done('B')).toHaveAttribute('aria-disabled', 'false')
    await page.unroute(calls)
  })

  await test.step('it is sent once more when the answer is lost, and its line comes', async () => {
    await page.route(calls, loseAnswer, { times: 1 })
    await page.waitForTimeout(700)
    await done('B').tap()
    await expect(line('B')).toBeFocused()
    await expect(names(page)).toHaveText(['C', 'D', 'E'])
  })

  await test.step('it is saved and both answers are lost: the list says so, and its line comes', async () => {
    let posts = 0
    await page.route(calls, (route) => (route.request().method() === 'POST' && ++posts <= 2 ? loseAnswer(route) : route.continue()))
    await page.waitForTimeout(700)
    await done('C').tap()
    await expect(line('C')).toBeFocused()
    await expect(names(page)).toHaveText(['D', 'E'])
    await page.unroute(calls)
  })

  await test.step('it is saved and nothing is heard: its line comes when the page is shown with contact', async () => {
    await page.route(calls, loseAnswer)
    await page.waitForTimeout(700)
    await done('D').tap()
    await expect(page.getByRole('listitem').filter({ hasText: 'er ikke lagret' })).toContainText('«Ferdig»')
    await expect(done('D'), 'the last try has given up').toHaveAttribute('aria-disabled', 'false')
    await page.unroute(calls)
    await field(page).focus()
    await shownAgain(page)
    await expect(line('D')).toBeVisible()
    await expect(names(page)).toHaveText(['E'])
    await expect(field(page), 'nobody asked for the focus to move').toBeFocused()
  })

  await test.step('when every answer is lost, the focus stays on the page', async () => {
    await page.route(calls, (route) => (route.request().method() === 'POST' ? loseAnswer(route) : route.continue()))
    await page.waitForTimeout(700)
    await done('E').focus()
    await done('E').tap()
    await expect(names(page)).toHaveCount(0)
    // The list is empty before the page asks once more for the time. Ending the test then stops the server with that request open.
    await expect(startButton(page), 'the last try has given up').toHaveAttribute('aria-disabled', 'false')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })
})

test('a slow answer never turns the clock back', async ({ page, serve }) => {
  await page.clock.install()
  await openFarm(page, (await serve(4118, { SEED: 'A:119.85' })).url)
  const clock = page.getByRole('listitem')
  await expect(clock).toContainText('1 min igjen til 2 timer')
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(calls, async (route) => {
    const response = await route.fetch()
    await held
    await route.fulfill({ response })
  })
  await shownAgain(page)
  await page.clock.fastForward('00:11') // the page gives up after 12 s
  await expect(clock).toContainText('0 min over 2 timer')
  const answered = page.waitForResponse(calls)
  answer()
  await (await answered).finished()
  await page.waitForTimeout(200)
  expect(await clock.textContent()).toContain('0 min over 2 timer')
})

test('the start bar never covers what has the focus', async ({ page, serve }) => {
  await openFarm(page, (await serve(4119, { SEED: Array.from({ length: 10 }, (_, i) => `Søye ${i}:${90 - i}`).join() })).url)
  const bar = (await page.locator('.dock').boundingBox())!
  for (let i = 0; i < 10; i++)
    for (const name of [`Ferdig, Søye ${i}`, `Vannblære, Søye ${i}`, `Lam født, Søye ${i}`]) {
      await page.keyboard.press('Tab')
      const button = page.getByRole('button', { name })
      await expect(button).toBeFocused()
      const box = (await button.boundingBox())!
      expect(box.y + box.height, name).toBeLessThanOrEqual(bar.y)
    }
})
