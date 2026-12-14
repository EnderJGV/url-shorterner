import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
// Bandeiras em SVG: o navegador só baixa as dos países que aparecem na tela
import 'flag-icons/css/flag-icons.min.css'
import './index.css'
import { getLocale } from './i18n'
import { createQueryClient } from './queryClient'

document.documentElement.lang = getLocale()

const queryClient = createQueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
