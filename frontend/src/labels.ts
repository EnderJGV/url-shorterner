import {
  AtSign,
  Bot,
  Briefcase,
  Camera,
  CircleQuestionMark,
  Globe,
  Mail,
  MessageCircle,
  Monitor,
  MousePointerClick,
  Music2,
  Search,
  Send,
  Smartphone,
  SquarePlay,
  Tablet,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Device, Stats } from './api/links'
import type { RankedItem } from './components/RankedBars'

export type PlaceLevel = 'regions' | 'cities' | 'countries'

const DEVICES: Record<Device, [string, LucideIcon]> = {
  mobile: ['Celular', Smartphone],
  tablet: ['Tablet', Tablet],
  desktop: ['Computador', Monitor],
  bot: ['Robôs e prévias de link', Bot],
  unknown: ['Não identificado', CircleQuestionMark],
}

// Nomes usados pela API em src/app/traffic.py. Outros sites aparecem com o próprio domínio
const SOURCES: Record<string, [string, LucideIcon]> = {
  instagram: ['Instagram', Camera],
  facebook: ['Facebook', Users],
  whatsapp: ['WhatsApp', MessageCircle],
  gmail: ['Gmail', Mail],
  google: ['Google', Search],
  x: ['X (Twitter)', AtSign],
  linkedin: ['LinkedIn', Briefcase],
  youtube: ['YouTube', SquarePlay],
  tiktok: ['TikTok', Music2],
  telegram: ['Telegram', Send],
  email: ['E-mail', Mail],
}

const UNKNOWN_PLACE = 'Não identificada'
const countryNames = new Intl.DisplayNames('pt-BR', { type: 'region' })

export const deviceItems = (stats: Stats): RankedItem[] =>
  stats.devices.map(({ device, clicks }) => {
    const [label, icon] = DEVICES[device]
    return { label, icon, clicks }
  })

export const sourceItems = (stats: Stats): RankedItem[] =>
  stats.sources.map(({ source, clicks }) => {
    if (source === null) return { label: 'Direto ou não identificado', icon: MousePointerClick, clicks }
    const [label, icon] = SOURCES[source] ?? [source, Globe]
    return { label, icon, clicks }
  })

export const campaignItems = (stats: Stats): RankedItem[] =>
  stats.campaigns.map(({ campaign, clicks }) => ({ label: campaign ?? 'Sem campanha', clicks }))

export function placeItems(stats: Stats, level: PlaceLevel): RankedItem[] {
  const country = (code: string) => countryNames.of(code) ?? code
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ')

  if (level === 'countries') {
    return stats.countries.map((p) => ({
      label: p.country ? country(p.country) : UNKNOWN_PLACE,
      flag: p.country,
      clicks: p.clicks,
    }))
  }
  if (level === 'regions') {
    return stats.regions.map((p) => {
      if (!p.country) return { label: UNKNOWN_PLACE, flag: null, clicks: p.clicks }
      const label = join(p.region, country(p.country))
      return {
        label: p.region ? label : `${label} (estado não identificado)`,
        flag: p.country,
        clicks: p.clicks,
      }
    })
  }
  return stats.cities.map((p) => {
    if (!p.country) return { label: UNKNOWN_PLACE, flag: null, clicks: p.clicks }
    const label = join(p.city, p.region, country(p.country))
    return {
      label: p.city ? label : `${label} (cidade não identificada)`,
      flag: p.country,
      clicks: p.clicks,
    }
  })
}
