import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { Stats, StatsDays } from '../api/links'
import { campaignItems, deviceItems, sourceItems } from '../labels'
import { DailyChart } from './DailyChart'
import { Panel } from './Panel'
import { PlacesPanel } from './PlacesPanel'
import { RankedBars } from './RankedBars'
import { Segmented } from './Segmented'

const PERIODS: { value: StatsDays; label: string }[] = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
]

export function PeriodPicker(props: { value: StatsDays; onChange: (days: StatsDays) => void }) {
  return <Segmented label="Período" options={PERIODS} {...props} />
}

export function Tiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="border-line bg-line grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
      {items.map(({ label, value }) => (
        <div key={label} className="bg-surface min-w-0 p-4 sm:p-5">
          <dt className="text-muted text-sm">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Gráficos de um período. `children` entra antes dos rankings. */
export function StatsCharts({ stats, children }: { stats: Stats; children?: ReactNode }) {
  if (stats.period_total === 0) {
    return (
      <p className="border-line text-muted rounded-xl border border-dashed px-4 py-14 text-center text-sm">
        {stats.total === 0
          ? 'Nenhum acesso ainda. Compartilhe um link e volte aqui para ver os resultados.'
          : 'Nenhum acesso neste período. Tente um período maior.'}
      </p>
    )
  }
  const total = stats.period_total
  return (
    <>
      <Panel title="Acessos por dia">
        <DailyChart days={stats.by_day} />
      </Panel>
      {/* Colunas, e não grade: os cartões têm alturas diferentes e deixariam buracos */}
      <div className="gap-5 *:mb-5 *:break-inside-avoid lg:columns-2">
        {children}
        <PlacesPanel stats={stats} />
        <Panel title="Origem dos acessos">
          <RankedBars items={sourceItems(stats)} total={total} />
          {stats.sources.some(({ source }) => source === null) && (
            <p className="text-muted mt-5 text-xs">
              Aplicativos como o WhatsApp não informam a origem. Para identificar, divulgue um link de campanha.
            </p>
          )}
        </Panel>
        <Panel title="Aparelhos">
          <RankedBars items={deviceItems(stats)} total={total} />
        </Panel>
        {stats.campaigns.some(({ campaign }) => campaign !== null) && (
          <Panel title="Campanhas">
            <RankedBars items={campaignItems(stats)} total={total} />
          </Panel>
        )}
      </div>
    </>
  )
}

/** Carregando, erro ou conteúdo. Ao trocar o período, mantém os dados anteriores até os novos chegarem. */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) {
    return (
      <div className={`space-y-5 ${query.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={query.isPlaceholderData}>
        {children(query.data)}
      </div>
    )
  }
  if (query.isError) {
    return (
      <div role="alert" className="border-line rounded-xl border px-4 py-14 text-center text-sm">
        <p>{query.error.message}</p>
        <button type="button" onClick={() => query.refetch()} className="btn-quiet mt-4">
          Tentar de novo
        </button>
      </div>
    )
  }
  return (
    <p role="status" className="text-muted py-14 text-center text-sm">
      Carregando…
    </p>
  )
}
