import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

export default defineConfig({
  testDir: './tests/integration',
  testMatch: 'pwa-icon-output.spec.ts',
  workers: 1,
  timeout: 90_000,
  use: {
    baseURL: 'http://127.0.0.1:3102',
    launchOptions: process.env.NDJC_CHROMIUM_PATH
      ? { executablePath: process.env.NDJC_CHROMIUM_PATH } : undefined,
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } }
  ],
  webServer: [
    { command: 'node tests/fixtures/icon-cloud.mjs', url: 'http://127.0.0.1:3103/rest/v1/store_pwa_profiles',
      reuseExistingServer: false, timeout: 15000 },
    { command: 'npx next dev --webpack --hostname 127.0.0.1 --port 3102',
      url: 'http://127.0.0.1:3102/pwa/store_logo_a/manifest.webmanifest', reuseExistingServer: false, timeout: 120000,
      env: {
        NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL: 'http://127.0.0.1:3103',
        NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY: 'fixture-anon',
        NEXT_TELEMETRY_DISABLED: '1',
        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: resolve('tests/fixtures/next-font-mock.cjs')
      }
    }
  ]
})
