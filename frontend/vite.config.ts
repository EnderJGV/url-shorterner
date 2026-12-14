import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const api = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'URL Shortener',
        short_name: 'Links',
        description: 'Encurte, organize e acompanhe os seus links.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#f4f6fb',
        theme_color: '#2450e6',
        icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        shortcuts: [
          { name: 'Novo link', url: '/#/novo' },
          { name: 'Links', url: '/#/links' },
        ],
      },
      workbox: {
        // Sem as bandeiras (centenas de SVGs): são baixadas só quando aparecem
        globPatterns: ['**/*.{js,css,html,woff2}', 'favicon.svg'],
        // Só a página inicial é o app: links curtos (/{code}) e a API sempre vão para o servidor
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^\/$/],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  server: {
    // Evita CORS em desenvolvimento: o navegador só fala com o Vite
    proxy: { '/api/': api },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Os testes de ponta a ponta rodam com o Playwright (npm run e2e)
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
