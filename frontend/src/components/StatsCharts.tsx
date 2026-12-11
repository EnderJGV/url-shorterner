import { ChartColumn, Clock, Megaphone, MonitorSmartphone, MousePointerClick, Share2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Stats, StatsDays } from '../api/links'
import { campaignItems, deviceItems, sourceItems } from '../labels'
import { DailyChart } from './DailyChart'
import { EmptyState } from './EmptyState'
import { HourHeatmap } from './HourHeatmap'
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

/** Gráficos de um período. `children` entra antes dos rankings. */
export function StatsCharts({ stats, children }: { stats: Stats; children?: ReactNode }) {
  if (stats.period_total === 0) {
    return stats.total === 0 ? (
      <EmptyState icon={MousePointerClick} title="Nenhum acesso ainda">
        Compartilhe um link e volte aqui para ver os resultados.
      </EmptyState>
    ) : (
      <EmptyState icon={MousePointerClick} title="Nenhum acesso neste período">
        Tente um período maior.
      </EmptyState>
    )
  }
  const total = stats.period_total
  return (
    <>
      <Panel title="Acessos por dia" icon={ChartColumn}>
        <DailyChart days={stats.by_day} />
      </Panel>
      {/* Colunas, e não grade: os cartões têm alturas diferentes e deixariam buracos */}
      <div className="gap-5 *:mb-5 *:break-inside-avoid lg:columns-2">
        {children}
        <PlacesPanel stats={stats} />
        <Panel title="Horários de pico" icon={Clock}>
          <HourHeatmap hours={stats.by_hour} />
        </Panel>
        <Panel title="Origem dos acessos" icon={Share2}>
          <RankedBars items={sourceItems(stats)} total={total} />
          {stats.sources.some(({ source }) => source === null) && (
            <p className="text-muted mt-5 text-xs">
              Aplicativos como o WhatsApp não informam a origem. Para identificar, divulgue um link de campanha.
            </p>
          )}
        </Panel>
        <Panel title="Aparelhos" icon={MonitorSmartphone}>
          <RankedBars items={deviceItems(stats)} total={total} />
        </Panel>
        {stats.campaigns.some(({ campaign }) => campaign !== null) && (
          <Panel title="Campanhas" icon={Megaphone}>
            <RankedBars items={campaignItems(stats)} total={total} />
          </Panel>
        )}
      </div>
    </>
  )
}
