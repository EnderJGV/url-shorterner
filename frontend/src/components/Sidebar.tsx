import { LayoutDashboard, Link2, LogOut, Moon, Plus, Sun } from 'lucide-react'
import type { User } from '../api/auth'
import { useLogout } from '../hooks/useAuth'
import { routes, type Route } from '../hooks/useHashRoute'
import { useTheme } from '../hooks/useTheme'

const ITEMS = [
  { href: routes.dashboard, label: 'Dashboard', icon: LayoutDashboard, pages: ['dashboard'] },
  { href: routes.links, label: 'Links', icon: Link2, pages: ['links', 'link'] },
]

const ITEM =
  'text-sidebar-muted hover:text-sidebar-ink flex h-10 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors'

/** Menu à esquerda no computador e no topo em telas pequenas. */
export function Sidebar({ page, user }: { page: Route['page']; user: User }) {
  const { theme, toggle } = useTheme()
  const logout = useLogout()
  const themeLabel = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'

  return (
    <aside className="bg-sidebar text-sidebar-ink flex shrink-0 flex-wrap items-center justify-between gap-x-4 px-4 pt-3 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:flex-nowrap md:items-stretch md:justify-start md:p-4">
      <a href={routes.dashboard} className="flex items-center gap-2.5 font-semibold tracking-tight md:px-2 md:py-2">
        <img src="/favicon.svg" alt="" className="size-7" />
        URL Shortener
      </a>

      <a href={routes.newLink} className="btn-primary mt-6 h-10 text-sm max-md:hidden">
        <Plus size={18} aria-hidden />
        Novo link
      </a>

      <nav aria-label="Principal" className="order-last w-full py-2 md:order-none md:mt-4 md:flex-1 md:py-0">
        <ul className="flex gap-1 md:flex-col">
          {ITEMS.map(({ href, label, icon: Icon, pages }) => (
            <li key={href} className="flex-1 md:flex-none">
              <a
                href={href}
                aria-current={pages.includes(page) ? 'page' : undefined}
                className={`${ITEM} aria-[current]:bg-sidebar-active aria-[current]:text-sidebar-ink justify-center md:justify-start`}
              >
                <Icon size={18} aria-hidden />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex md:flex-col">
        <button type="button" onClick={toggle} aria-label={themeLabel} className={ITEM}>
          {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          <span className="max-md:hidden">{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
        </button>
        <button
          type="button"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          aria-label="Sair"
          title={`Sair de ${user.email}`}
          className={ITEM}
        >
          <LogOut size={18} aria-hidden />
          <span className="max-md:hidden">{logout.isError ? 'Não saiu, tentar de novo' : 'Sair'}</span>
        </button>
        <div className="border-sidebar-active mt-3 flex items-center gap-3 border-t px-1 pt-4 pb-1 text-sm max-md:hidden">
          <span
            className="bg-sidebar-active flex size-9 shrink-0 items-center justify-center rounded-full font-semibold"
            aria-hidden
          >
            {user.name[0]?.toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{user.name}</p>
            <p className="text-sidebar-muted truncate">{user.email}</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
