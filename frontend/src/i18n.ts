import { useSyncExternalStore } from 'react'
import { en } from './locales/en'
import { es } from './locales/es'

/**
 * Tradução leve: o texto em português é a própria chave. Sem tradução no dicionário, aparece o português.
 * Também traduz as mensagens de erro da API, que vêm em português.
 */
export type Locale = 'pt-BR' | 'en' | 'es'
export const LOCALES: { value: Locale; label: string }[] = [
  { value: 'pt-BR', label: 'Português' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

const DICTIONARIES: Partial<Record<Locale, Record<string, string>>> = { en, es }

const KEY = 'locale'
const listeners = new Set<() => void>()

function detect(): Locale {
  try {
    const saved = localStorage.getItem(KEY)
    if (LOCALES.some((locale) => locale.value === saved)) return saved as Locale
  } catch {
    // sem armazenamento: usa o idioma do navegador
  }
  const language = navigator.language?.toLowerCase() ?? ''
  if (language.startsWith('pt')) return 'pt-BR'
  if (language.startsWith('es')) return 'es'
  return 'en'
}

let current: Locale = typeof navigator === 'undefined' ? 'pt-BR' : detect()

export const getLocale = () => current

export function setLocale(locale: Locale) {
  current = locale
  try {
    localStorage.setItem(KEY, locale)
  } catch {
    // vale só nesta visita
  }
  document.documentElement.lang = locale
  listeners.forEach((listener) => listener())
}

export function t(text: string, vars?: Record<string, string | number>): string {
  const translated = DICTIONARIES[current]?.[text] ?? text
  return vars ? translated.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`)) : translated
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Use nos componentes: muda de idioma sem recarregar a página. */
export function useT() {
  useSyncExternalStore(subscribe, getLocale)
  return t
}
