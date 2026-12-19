import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  timeout: 60000,
  workers: 1,
  expect: { timeout: 12000 },
  use: {
    baseURL: 'http://localhost:3107',
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
    channel: process.env.PW_CHANNEL || undefined,
  },
  reporter: 'list',
});
