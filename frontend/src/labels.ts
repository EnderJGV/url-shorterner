import type { Device, Stats } from './api/links'
import type { RankedItem } from './components/RankedBars'

export type PlaceLevel = 'regions' | 'cities' | 'countries'

const DEVICES: Record<Device, string> = {
  mobile: 'Celular',
  tablet: 'Tablet',
  desktop: 'Computador',
  bot: 'Robôs e prévias de link',
  unknown: 'Não identificado',
}

// Nomes usados pela API em src/app/traffic.py. Outros sites aparecem com o próprio domínio
const SOURCES: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  gmail: 'Gmail',
  google: 'Google',
  x: 'X (Twitter)',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  telegram: 'Telegram',
  email: 'E-mail',
}

const UNKNOWN_PLACE = 'Não identificada'
const countryNames = new Intl.DisplayNames('pt-BR', { type: 'region' })

export const deviceItems = (stats: Stats): RankedItem[] =>
  stats.devices.map(({ device, clicks }) => ({ label: DEVICES[device], clicks }))

export const sourceItems = (stats: Stats): RankedItem[] =>
  stats.sources.map(({ source, clicks }) => ({
    label: source === null ? 'Direto ou não identificado' : (SOURCES[source] ?? source),
    clicks,
  }))

export const campaignItems = (stats: Stats): RankedItem[] =>
  stats.campaigns.map(({ campaign, clicks }) => ({ label: campaign ?? 'Sem campanha', clicks }))

export function placeItems(stats: Stats, level: PlaceLevel): RankedItem[] {
  const country = (code: string) => countryNames.of(code) ?? code
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ')

  if (level === 'countries') {
    return stats.countries.map((p) => ({ label: p.country ? country(p.country) : UNKNOWN_PLACE, clicks: p.clicks }))
  }
  if (level === 'regions') {
    return stats.regions.map((p) => {
      if (!p.country) return { label: UNKNOWN_PLACE, clicks: p.clicks }
      const label = join(p.region, country(p.country))
      return { label: p.region ? label : `${label} (estado não identificado)`, clicks: p.clicks }
    })
  }
  return stats.cities.map((p) => {
    if (!p.country) return { label: UNKNOWN_PLACE, clicks: p.clicks }
    const label = join(p.city, p.region, country(p.country))
    return { label: p.city ? label : `${label} (cidade não identificada)`, clicks: p.clicks }
  })
}
