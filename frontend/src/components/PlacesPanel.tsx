import { MapPin } from 'lucide-react'
import { useState } from 'react'
import type { Stats } from '../api/links'
import { placeItems, type PlaceLevel } from '../labels'
import { Panel } from './Panel'
import { RankedBars } from './RankedBars'
import { Segmented } from './Segmented'

const LEVELS: { value: PlaceLevel; label: string }[] = [
  { value: 'regions', label: 'Estados' },
  { value: 'cities', label: 'Cidades' },
  { value: 'countries', label: 'Países' },
]

// Créditos exigidos pela licença de cada base
const CREDITS = {
  dbip: { text: 'IP Geolocation by DB-IP', href: 'https://db-ip.com' },
  maxmind: { text: 'Includes GeoLite Data created by MaxMind', href: 'https://www.maxmind.com' },
}

export function PlacesPanel({ stats }: { stats: Stats }) {
  const [level, setLevel] = useState<PlaceLevel>('regions')
  const credit = stats.region_provider && CREDITS[stats.region_provider]
  const located = stats.countries.some(({ country }) => country !== null)

  return (
    <Panel
      title="De onde acessam"
      icon={MapPin}
      action={located && <Segmented label="Agrupar por" options={LEVELS} value={level} onChange={setLevel} />}
    >
      {located ? (
        <RankedBars items={placeItems(stats, level)} total={stats.period_total} />
      ) : (
        <p className="text-muted text-sm">
          Nenhum acesso deste período tem região. Isso acontece com acessos antigos, feitos no próprio computador ou na
          rede local.
        </p>
      )}
      <p className="text-muted mt-5 text-xs">
        Estimativa pela operadora de internet: estado e cidade podem ser outros.{' '}
        {credit && (
          <a href={credit.href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {credit.text}
          </a>
        )}
      </p>
    </Panel>
  )
}
