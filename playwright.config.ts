import { defineConfig } from '@playwright/test'

const PORT = Number(process.env.PORT ?? 3100)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 } },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: true,
    // The browser tests use made-up answers. An empty key makes sure they never spend credit.
    env: { ANTHROPIC_API_KEY: '' },
  },
})
