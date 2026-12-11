import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export const routes = {
  dashboard: '#/',
  links: '#/links',
  link: (code: string) => `#/links/${code}`,
}

export type Route = { page: 'dashboard' } | { page: 'links' } | { page: 'link'; code: string }

export function parseRoute(hash: string): Route {
  const code = /^#\/links\/([\w-]+)$/.exec(hash)?.[1]
  if (code) return { page: 'link', code }
  return { page: /^#\/links\/?$/.test(hash) ? 'links' : 'dashboard' }
}

/** Rotas no hash: não conflitam com os links curtos (/{code}) e dispensam configurar o servidor. */
export function useHashRoute() {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash))
}
