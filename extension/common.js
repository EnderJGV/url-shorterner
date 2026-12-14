// Configuração guardada pela página de opções
export async function getConfig() {
  const { url = '', key = '' } = await chrome.storage.local.get(['url', 'key'])
  return { url: url.replace(/\/+$/, ''), key }
}

export async function api(path, init = {}) {
  const { url, key } = await getConfig()
  if (!url || !key) throw new Error('Configure o endereço e a chave nas opções da extensão.')
  const response = await fetch(`${url}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, ...init.headers },
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = body?.detail
    throw new Error(Array.isArray(detail) ? detail.map((item) => item.msg.replace(/^Value error, /, '')).join(' ') : detail || `Erro ${response.status}`)
  }
  return body
}

export const shortUrl = (base, link) => (link.domain ? `https://${link.domain}/${link.code}` : `${base}/${link.code}`)
