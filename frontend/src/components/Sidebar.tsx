import { ChartLine, History, Languages, LayoutDashboard, Link2, LogOut, Moon, Plug, Plus, Sun, Users } from 'lucide-react'
import type { User } from '../api/auth'
import { useLogout } from '../hooks/useAuth'
import { routes, type Route } from '../hooks/useHashRoute'
import { useTheme } from '../hooks/useTheme'
import { useCanEdit, WorkspaceSwitcher } from './WorkspaceSwitcher'
import { getLocale, LOCALES, setLocale, useT, type Locale } from '../i18n'

const ITEMS = [
  { href: routes.dashboard, label: 'Dashboard', icon: LayoutDashboard, pages: ['dashboard'] },
  { href: routes.links, label: 'Links', icon: Link2, pages: ['links', 'link'] },
  { href: routes.compare([]), label: 'Comparar', icon: ChartLine, pages: ['compare'] },
  { href: routes.team, label: 'Equipe', icon: Users, pages: ['team'] },
  { href: routes.activity, label: 'Atividade', icon: History, pages: ['activity'] },
  { href: routes.integrations, label: 'Integrações', icon: Plug, pages: ['integrations'] },
]

const ITEM =
  'text-sidebar-muted hover:text-sidebar-ink flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-white/5'

/** Menu à esquerda no computador e no topo em telas pequenas. */
export function Sidebar({ page, user }: { page: Route['page']; user: User }) {
  const t = useT()
  const { theme, toggle } = useTheme()
  const logout = useLogout()
  const canEdit = useCanEdit()
  const dark = theme === 'dark'
  const themeLabel = t(dark ? 'Usar tema claro' : 'Usar tema escuro')

  return (
    <aside className="bg-sidebar text-sidebar-ink md:border-sidebar-line flex shrink-0 flex-wrap items-center justify-between gap-x-4 px-4 pt-3 md:sticky md:top-0 md:h-dvh md:w-64 md:flex-col md:flex-nowrap md:items-stretch md:justify-start md:border-r md:px-4 md:py-5">
      <a href={routes.dashboard} className="flex items-center gap-3 md:px-2">
        <img src="/favicon.svg" alt="" className="size-8" />
        <span className="leading-tight">
          <span className="block font-semibold tracking-tight">URL Shortener</span>
          <span className="text-sidebar-muted block text-xs max-md:hidden">{t('Painel de links')}</span>
        </span>
      </a>

      <WorkspaceSwitcher />

      {canEdit && (
        <a href={routes.newLink} className="btn-primary mt-4 h-10 rounded-lg text-sm max-md:hidden">
          <Plus size={18} aria-hidden />
          {t('Novo link')}
        </a>
      )}

      <nav aria-label="Principal" className="order-last w-full py-2 md:order-none md:mt-7 md:flex-1 md:py-0">
        <p className="text-sidebar-muted mb-2 px-3 text-[0.7rem] font-semibold tracking-wider uppercase max-md:hidden">
          {t('Menu')}
        </p>
        <ul className="flex gap-1 md:flex-col">
          {ITEMS.map(({ href, label, icon: Icon, pages }) => (
            <li key={href} className="flex-1 md:flex-none">
              <a
                href={href}
                aria-current={pages.includes(page) ? 'page' : undefined}
                className={`${ITEM} aria-[current]:bg-sidebar-active aria-[current]:text-sidebar-ink relative justify-center md:justify-start`}
              >
                {/* Marca a página atual na borda esquerda */}
                {pages.includes(page) && (
                  <span className="bg-chart-on-dark absolute top-2 bottom-2 -left-4 w-1 rounded-r-full max-md:hidden" />
                )}
                <Icon size={18} aria-hidden />
                {/* No celular, só os ícones cabem na faixa do topo */}
                <span className="max-md:sr-only">{t(label)}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center md:flex-col md:items-stretch md:gap-3">
        <label className={`${ITEM} max-md:hidden md:justify-between`}>
          <span className="flex items-center gap-3">
            <Languages size={18} aria-hidden />
            {t('Idioma')}
          </span>
          <select
            value={getLocale()}
            onChange={(event) => setLocale(event.target.value as Locale)}
            className="bg-sidebar text-sidebar-ink cursor-pointer rounded text-sm outline-none"
          >
            {LOCALES.map((locale) => (
              <option key={locale.value} value={locale.value}>{locale.label}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={toggle} aria-label={themeLabel} className={`${ITEM} md:justify-between`}>
          <span className="flex items-center gap-3">
            {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
            <span className="max-md:hidden">{t('Tema escuro')}</span>
          </span>
          {/* Chave que mostra se o tema escuro está ligado */}
          <span
            className={`relative h-5 w-9 rounded-full transition-colors max-md:hidden ${dark ? 'bg-chart-on-dark' : 'bg-sidebar-active'}`}
            aria-hidden
          >
            <span
              className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${dark ? 'left-4.5' : 'left-0.5'}`}
            />
          </span>
        </button>

        {/* No celular, só o botão de sair aparece */}
        <div className="bg-sidebar-active/60 flex items-center gap-3 rounded-xl p-2.5 max-md:contents">
          <span
            className="bg-accent text-on-accent flex size-9 shrink-0 items-center justify-center rounded-full font-semibold max-md:hidden"
            aria-hidden
          >
            {user.name[0]?.toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 text-sm max-md:hidden">
            <p className="truncate font-medium">{user.name}</p>
            <p className="text-sidebar-muted truncate text-xs">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            aria-label={t('Sair')}
            title={logout.isError ? 'Não saiu, tente de novo' : `Sair de ${user.email}`}
            className="text-sidebar-muted hover:text-sidebar-ink inline-flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 md:size-8"
          >
            <LogOut size={17} aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  )
}
