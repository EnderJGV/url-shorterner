import { useEffect, useState } from 'react'
import { routes } from './useHashRoute'

export const SHORTCUTS = [
  { keys: ['n'], label: 'Novo link' },
  { keys: ['/'], label: 'Buscar links' },
  { keys: ['g', 'd'], label: 'Ir para o dashboard' },
  { keys: ['g', 'l'], label: 'Ir para os links' },
  { keys: ['g', 'a'], label: 'Ir para a atividade' },
  { keys: ['?'], label: 'Mostrar os atalhos' },
] as const

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

function focusSearch() {
  const search = document.querySelector<HTMLInputElement>('input[type="search"]')
  if (search) search.focus()
  else {
    window.location.hash = routes.links
    // A lista ainda vai aparecer: tenta de novo logo depois
    setTimeout(() => document.querySelector<HTMLInputElement>('input[type="search"]')?.focus(), 300)
  }
}

/** Atalhos de teclado do painel. Não disparam enquanto se digita num campo ou com uma janela aberta. */
export function useShortcuts(canEdit: boolean) {
  const [help, setHelp] = useState(false)
  useEffect(() => {
    let pending: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || document.querySelector('dialog[open]')) return
      const key = event.key
      if (pending === 'g') {
        pending = null
        const target = { d: routes.dashboard, l: routes.links, a: routes.activity }[key]
        if (target) {
          event.preventDefault()
          window.location.hash = target
        }
        return
      }
      if (key === 'g') {
        pending = 'g'
        clearTimeout(timer)
        timer = setTimeout(() => (pending = null), 1000)
      } else if (key === 'n' && canEdit) {
        event.preventDefault()
        window.location.hash = routes.newLink
      } else if (key === '/') {
        event.preventDefault()
        focusSearch()
      } else if (key === '?') {
        event.preventDefault()
        setHelp(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(timer)
    }
  }, [canEdit])
  return { help, closeHelp: () => setHelp(false) }
}
