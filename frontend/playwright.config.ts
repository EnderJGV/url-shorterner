import { defineConfig, devices } from '@playwright/test'

// Portas próprias: não esbarram no `fastapi dev` (8000) nem no `npm run dev` (5173) de quem está desenvolvendo
const API_PORT = 8011
const WEB_PORT = 5174
// Banco descartável. Localmente, o mesmo que o pytest usa e limpa; no CI, o banco do serviço
const DB_NAME = process.env.E2E_DB_NAME ?? 'shortener_db_test'

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `uv run --project .. uvicorn app.main:app --app-dir ../src --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      env: { DB_NAME, RATE_LIMIT_ENABLED: 'false', GEOIP_DB_PATH: 'nao-existe.mmdb', SMTP_HOST: '' },
      timeout: 60_000,
    },
    {
      // O build de produção, servido pelo vite preview: o mais próximo do que vai ao ar
      command: `npx vite build && npx vite preview --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}`,
        VITE_SHORT_URL_BASE: `http://127.0.0.1:${API_PORT}`,
      },
    },
  ],
})
