const trimSlash = (url: string) => url.replace(/\/+$/, '')

export const API_URL = trimSlash(import.meta.env.VITE_API_URL ?? '')

const SHORT_URL_BASE = trimSlash(
  import.meta.env.VITE_SHORT_URL_BASE ||
    API_URL ||
    (import.meta.env.DEV ? 'http://127.0.0.1:8000' : window.location.origin),
)

export const shortUrl = (code: string) => `${SHORT_URL_BASE}/${code}`

/** Sem o protocolo, para mostrar na tela. */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
