import { LayoutDashboard, Link2, Moon, Sun } from 'lucide-react'
import { routes, type Route } from '../hooks/useHashRoute'
import { useTheme } from '../hooks/useTheme'

const ITEMS = [
  { href: routes.dashboard, label: 'Dashboard', icon: LayoutDashboard, pages: ['dashboard'] },
  { href: routes.links, label: 'Links', icon: Link2, pages: ['links', 'link'] },
]

/** Menu à esquerda no computador e no topo em telas pequenas. */
export function Sidebar({ page }: { page: Route['page'] }) {
  const { theme, toggle } = useTheme()
  const themeLabel = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'

  return (
    <aside className="bg-sidebar text-sidebar-ink flex shrink-0 flex-wrap items-center justify-between gap-x-4 px-4 pt-3 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:flex-nowrap md:items-stretch md:justify-start md:p-4">
      <a href={routes.dashboard} className="flex items-center gap-2.5 font-semibold tracking-tight md:px-2 md:py-2">
        <img src="/favicon.svg" alt="" className="size-7" />
        URL Shortener
      </a>

      <nav aria-label="Principal" className="order-last w-full py-2 md:order-none md:mt-6 md:flex-1 md:py-0">
        <ul className="flex gap-1 md:flex-col">
          {ITEMS.map(({ href, label, icon: Icon, pages }) => (
            <li key={href} className="flex-1 md:flex-none">
              <a
                href={href}
                aria-current={pages.includes(page) ? 'page' : undefined}
                className="text-sidebar-muted hover:text-sidebar-ink aria-[current]:bg-sidebar-active aria-[current]:text-sidebar-ink flex h-10 items-center justify-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors md:justify-start"
              >
                <Icon size={18} aria-hidden />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <button
        type="button"
        onClick={toggle}
        aria-label={themeLabel}
        className="text-sidebar-muted hover:text-sidebar-ink inline-flex h-10 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors"
      >
        {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
        <span className="max-md:hidden">{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
      </button>
    </aside>
  )
}
