import { defineConfig } from '@playwright/test'

const python = process.env.PYTHON || 'python'
export default defineConfig({
  testDir: '.',
  workers: 1,
  // Set CHROME_PATH to use a Chromium you already have.
  use: { baseURL: 'http://127.0.0.1:8010', channel: 'chromium', launchOptions: { executablePath: process.env.CHROME_PATH } },
  webServer: {
    command: `${python} -m uvicorn app.main:app --port 8010`,
    cwd: import.meta.dirname + '/../backend',
    url: 'http://127.0.0.1:8010/api/health',
    env: { DATABASE_URL: 'sqlite:///./e2e.db', CLOUDFLARE_API_TOKEN: '' },
  },
})
