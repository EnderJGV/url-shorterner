import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../hooks/useTheme'

export function Header() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'

  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <a href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
        <img src="/favicon.svg" alt="" className="size-7" />
        URL Shortener
      </a>
      <div className="flex items-center gap-1">
        <a
          href="https://github.com/EnderJGV/url-shorterner"
          target="_blank"
          rel="noreferrer"
          className="text-muted hover:text-ink inline-flex h-10 items-center rounded-md px-3 text-sm font-medium"
        >
          GitHub
        </a>
        <button type="button" onClick={toggle} aria-label={label} title={label} className="btn-icon">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  )
}
