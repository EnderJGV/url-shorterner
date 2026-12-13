const trimSlash = (url: string) => url.replace(/\/+$/, '')

export const API_URL = trimSlash(import.meta.env.VITE_API_URL ?? '')

const SHORT_URL_BASE = trimSlash(
  import.meta.env.VITE_SHORT_URL_BASE ||
    API_URL ||
    (import.meta.env.DEV ? 'http://127.0.0.1:8000' : window.location.origin),
)

/** Com um domínio próprio, o link usa ele. */
export const shortUrl = (code: string, domain?: string | null) =>
  domain ? `https://${domain}/${code}` : `${SHORT_URL_BASE}/${code}`

/** Sem o protocolo, para mostrar na tela. */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** Link curto com os parâmetros UTM preenchidos. A API registra e repassa ao destino. */
export function campaignUrl(code: string, utm: { source: string; medium: string; campaign: string }, domain?: string | null) {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(utm)) {
    if (value.trim()) params.set(`utm_${name}`, value.trim())
  }
  return `${shortUrl(code, domain)}?${params}`
}
