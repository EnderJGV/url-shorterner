import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export const routes = {
  dashboard: '#/',
  links: '#/links',
  newLink: '#/novo',
  link: (code: string) => `#/links/${code}`,
  team: '#/equipe',
  activity: '#/atividade',
  integrations: '#/integracoes',
  compare: (codes: string[]) => `#/comparar/${codes.join(',')}`,
  invite: (token: string) => `#/convite/${token}`,
}

/** Links enviados por e-mail. Abrem com ou sem login. */
export type TokenRoute =
  | { page: 'reset-password'; token: string }
  | { page: 'verify-email'; token: string }
  | { page: 'invite'; token: string }

export function parseTokenRoute(hash: string): TokenRoute | null {
  const [, kind, token] = /^#\/(nova-senha|verificar-email|convite)\/([\w-]+)$/.exec(hash) ?? []
  if (!token) return null
  const page = ({ 'nova-senha': 'reset-password', 'verificar-email': 'verify-email', convite: 'invite' } as const)[kind as 'convite']
  return { page, token }
}

export type Route = { page: 'dashboard' } | { page: 'team' } | { page: 'activity' } | { page: 'integrations' } | { page: 'compare'; codes: string[] } | { page: 'links'; creating: boolean } | { page: 'link'; code: string }

export function parseRoute(hash: string): Route {
  const code = /^#\/links\/([\w-]+)$/.exec(hash)?.[1]
  if (code) return { page: 'link', code }
  if (hash === routes.newLink) return { page: 'links', creating: true }
  if (hash === routes.team) return { page: 'team' }
  if (hash === routes.activity) return { page: 'activity' }
  if (hash === routes.integrations) return { page: 'integrations' }
  const compare = /^#\/comparar\/?([\w,-]*)$/.exec(hash)
  if (compare) return { page: 'compare', codes: compare[1]!.split(',').filter(Boolean) }
  if (/^#\/links\/?$/.test(hash)) return { page: 'links', creating: false }
  return { page: 'dashboard' }
}

/** Rotas no hash: não conflitam com os links curtos (/{code}) e dispensam configurar o servidor. */
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash)

export function useHashRoute() {
  return parseRoute(useHash())
}

export function useTokenRoute() {
  return parseTokenRoute(useHash())
}
