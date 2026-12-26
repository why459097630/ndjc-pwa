import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['json', { outputFile: '.cache/acceptance/playwright.json' }]],
  outputDir: '.cache/acceptance/artifacts',
  use: {
    baseURL: 'http://127.0.0.1:3100',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.NDJC_CHROMIUM_PATH
      ? { executablePath: process.env.NDJC_CHROMIUM_PATH }
      : undefined
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    command: process.env.NDJC_E2E_PRODUCTION
      ? 'npx next start --hostname 127.0.0.1 --port 3100'
      : 'npx next dev --webpack --hostname 127.0.0.1 --port 3100',
    url: 'http://127.0.0.1:3100',
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL: 'https://ndjc-test.invalid',
      NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY: 'ndjc-test-anon',
      NEXT_PUBLIC_NDJC_WEB_URL: 'https://ndjc-test.invalid',
      NEXT_PUBLIC_BOOKING_PAYMENTS_BACKEND: process.env.NDJC_E2E_VERCEL_PAYMENTS ? 'vercel' : 'edge',
      NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY: Buffer.from([4, ...Array(64).fill(1)]).toString('base64url'),
      NEXT_TELEMETRY_DISABLED: '1'
    }
  }
})
