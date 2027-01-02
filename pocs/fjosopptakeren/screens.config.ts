import { defineConfig } from '@playwright/test'

/** Takes the pictures of every screen: `docs/agents/verify/screens.sh`. They are no tests, so `pnpm test` doesn't run them. */
export default defineConfig({
  testDir: 'screens',
  fullyParallel: true,
  workers: 4,
  retries: 2, // now and then another program takes one of the free ports before ours has it
  timeout: 240_000,
  globalTimeout: 300_000, // for a run by hand; `screens.sh` gives what is left of its own time
  expect: { timeout: 20_000 },
  globalSetup: './screens/screens.ts', // and it gives the check that is run last
  reporter: 'list',
})
