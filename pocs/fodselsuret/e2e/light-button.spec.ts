import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test.use({ isMobile: false, hasTouch: false }) // a mouse: it hovers before it presses

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

// The design system has the northern light look (#201), where a press darkens the whole button. This app keeps the look from before until #202.
for (const [whose, css, property, hovered, pressed] of [
  ['the design system', read('../../../docs/design/tokens.css') + read('../../../docs/design/components.css'), 'filter', 'brightness(1.12)', 'brightness(0.88)'],
  ['this app', read('../src/styles.css'), 'background-color', 'rgb(238, 244, 236)', 'rgb(185, 196, 183)'],
] as const) {
  test(`the light button of ${whose} never lets the dark page through, and shows that it is pressed`, async ({ page }) => {
    await page.setContent(`<style>${css} body { background: var(--bg) }</style><button class="lv-btn lv-main">Åpne</button>`)
    const button = page.getByRole('button', { name: 'Åpne' })
    await button.evaluate((el) => {
      const seen: string[] = []
      Object.assign(window, { seen })
      const look = () => {
        const { backgroundColor, backgroundImage, filter } = getComputedStyle(el)
        const now = `${backgroundColor} ${filter}` + (backgroundImage === 'none' ? '' : ' under the gradient')
        if (seen.at(-1) !== now) seen.push(now)
        requestAnimationFrame(look)
      }
      look()
    })

    await button.hover()
    await expect(button, 'hovered').toHaveCSS(property, hovered)
    await page.mouse.down()
    await expect(button, 'pressed').toHaveCSS(property, pressed)
    await page.mouse.up()
    await page.mouse.move(300, 300)
    await expect(button, 'at rest').toHaveCSS('background-image', /gradient/)

    const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen)
    expect(seen.length, 'the frames were read').toBeGreaterThan(3)
    expect(seen.filter((now) => now.startsWith('rgba') && !now.endsWith('gradient')), `see-through frames of: ${seen.join(', ')}`).toEqual([])
  })
}
