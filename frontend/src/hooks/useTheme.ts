import { useState } from 'react'

type Theme = 'light' | 'dark'

/** O tema inicial é definido no index.html. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // A escolha só não fica salva
    }
    setTheme(next)
  }

  return { theme, toggle }
}
