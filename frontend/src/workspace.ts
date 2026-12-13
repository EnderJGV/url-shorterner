import { useSyncExternalStore } from 'react'

/** Espaço escolhido, guardado no navegador. Vazio: o primeiro da conta. */
const KEY = 'workspace'
const listeners = new Set<() => void>()

export function getWorkspaceId(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setWorkspaceId(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, String(id))
  } catch {
    // Navegação privada sem armazenamento: fica no primeiro espaço
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useWorkspaceId = () => useSyncExternalStore(subscribe, getWorkspaceId)
