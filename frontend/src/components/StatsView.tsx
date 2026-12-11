import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { Device, Stats, StatsDays } from '../api/links'
import { DailyChart } from './DailyChart'
import { RankedBars } from './RankedBars'
import { Segmented } from './Segmented'

const PERIODS: { value: StatsDays; label: string }[] = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
]

const DEVICES: Record<Device, string> = {
  mobile: 'Celular',
  tablet: 'Tablet',
  desktop: 'Computador',
  bot: 'Robôs e prévias de link',
  unknown: 'Não identificado',
}

export function PeriodPicker(props: { value: StatsDays; onChange: (days: StatsDays) => void }) {
  return <Segmented label="Período" options={PERIODS} {...props} />
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-line bg-surface min-w-0 rounded-xl border p-5 sm:p-6">
      <h2 className="mb-5 font-semibold">{title}</h2>
      {children}
    </section>
  )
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

/** Gráfico por dia e aparelhos. `children` entra ao lado dos aparelhos. */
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
  return (
    <>
      <Panel title="Acessos por dia">
        <DailyChart days={stats.by_day} />
      </Panel>
      <div className={children ? 'grid items-start gap-5 lg:grid-cols-2' : undefined}>
        {children}
        <Panel title="Aparelhos">
          <RankedBars
            items={stats.devices.map(({ device, clicks }) => ({ label: DEVICES[device], clicks }))}
            total={stats.period_total}
          />
        </Panel>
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
