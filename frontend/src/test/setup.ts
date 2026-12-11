import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// O jsdom não implementa rolagem. Navegadores novos devolvem uma Promise
window.scrollTo = (() => Promise.resolve()) as typeof window.scrollTo

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
  vi.unstubAllGlobals()
})
