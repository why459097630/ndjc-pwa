import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests/merchant-mcp/e2e', workers: 1, timeout: 90_000,
  use: { baseURL: 'http://127.0.0.1:3200', trace: 'retain-on-failure',
    launchOptions: process.env.NDJC_CHROMIUM_PATH ? { executablePath: process.env.NDJC_CHROMIUM_PATH } : {} },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: [
    { command: 'node tests/merchant-mcp/mock-supabase.mjs', url: 'http://127.0.0.1:3211/health', reuseExistingServer: false },
    { command: 'npx next dev --webpack --hostname 127.0.0.1 --port 3200', url: 'http://127.0.0.1:3200',
      timeout: 120_000, reuseExistingServer: false, env: {
        APP_CLOUD_SUPABASE_URL: 'http://127.0.0.1:3211', NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL: 'http://127.0.0.1:3211',
        APP_CLOUD_SUPABASE_SERVICE_ROLE_KEY: 'test-service-key', NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY: 'test-anon-key',
        NDJC_MCP_ORIGIN: 'http://127.0.0.1:3200', NDJC_PWA_ORIGIN: 'http://127.0.0.1:3200',
        NDJC_MCP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), NEXT_TELEMETRY_DISABLED: '1'
      } }
  ]
})
