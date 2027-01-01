import { defineConfig } from '@playwright/test'

/** Takes the pictures of every screen: `docs/agents/verify/screens.sh`. They are no tests, so `pnpm test` doesn't run them. */
export default defineConfig({
  testDir: 'screens',
  fullyParallel: true,
  workers: 4,
  retries: 2, // now and then another program takes one of the free ports before ours has it
  timeout: 240_000,
  globalTimeout: 300_000, // ends by itself, and stops what it started, before who asked for the pictures gives up at seven minutes
  expect: { timeout: 20_000 },
  globalSetup: './screens/clear.ts',
  globalTeardown: './screens/screens.ts',
  reporter: 'list',
})
