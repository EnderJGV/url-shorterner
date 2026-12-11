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
}

export type Route = { page: 'dashboard' } | { page: 'links'; creating: boolean } | { page: 'link'; code: string }

export function parseRoute(hash: string): Route {
  const code = /^#\/links\/([\w-]+)$/.exec(hash)?.[1]
  if (code) return { page: 'link', code }
  if (hash === routes.newLink) return { page: 'links', creating: true }
  if (/^#\/links\/?$/.test(hash)) return { page: 'links', creating: false }
  return { page: 'dashboard' }
}

/** Rotas no hash: não conflitam com os links curtos (/{code}) e dispensam configurar o servidor. */
export function useHashRoute() {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash))
}
