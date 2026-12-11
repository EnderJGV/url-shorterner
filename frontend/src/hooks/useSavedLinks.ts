import { useCallback, useEffect, useState } from 'react'

export interface SavedLink {
  code: string
  original_url: string
}

const KEY = 'saved-links'
const LIMIT = 50

function read(): SavedLink[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(data)) return []
    return data.filter((l) => typeof l?.code === 'string' && typeof l?.original_url === 'string')
  } catch {
    return []
  }
}

/** Links criados neste navegador. Sem login, a API não sabe de quem é cada link. */
export function useSavedLinks() {
  const [links, setLinks] = useState(read)

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setLinks(read())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((change: (links: SavedLink[]) => SavedLink[]) => {
    const next = change(read()).slice(0, LIMIT)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Sem armazenamento, a lista vale só até fechar a página
    }
    setLinks(next)
  }, [])

  const save = useCallback(
    ({ code, original_url }: SavedLink) =>
      update((all) => [{ code, original_url }, ...all.filter((l) => l.code !== code)]),
    [update],
  )
  const remove = useCallback((code: string) => update((all) => all.filter((l) => l.code !== code)), [update])

  return { links, save, remove }
}
