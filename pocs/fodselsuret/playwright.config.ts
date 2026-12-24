import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // On a busy machine the first «Åpne», which starts the database, takes more than 5 s.
  // Below the 12 s after which the app gives up: a test of a server that hangs must not pass on that.
  expect: { timeout: 10_000 },
  use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
})
