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

/**
 * Gráficos de um período, em grade: 1 coluna no celular, 2 em telas médias e 3 nas grandes.
 * `side` fica ao lado do gráfico por dia. Sem ele, a região ocupa esse lugar.
 */
export function StatsCharts({ stats, side }: { stats: Stats; side?: ReactNode }) {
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
  const hasCampaigns = stats.campaigns.some(({ campaign }) => campaign !== null)
  const places = <PlacesPanel stats={stats} />
  const campaigns = hasCampaigns && (
    <div className={side ? 'lg:col-span-2 2xl:col-span-1' : undefined}>
      <Panel title="Campanhas" icon={Megaphone}>
        <RankedBars items={campaignItems(stats)} total={total} />
      </Panel>
    </div>
  )
  // Largura do mapa de horários para completar a última linha, sem deixar buracos na grade
  const heatmapSpan = side
    ? hasCampaigns
      ? 'lg:col-span-2'
      : 'lg:col-span-2 2xl:col-span-3'
    : hasCampaigns
      ? 'lg:col-span-2 2xl:col-span-3'
      : undefined

  return (
    // Cada cartão estica até a altura do mais alto da linha
    <div className="grid gap-5 *:h-full lg:grid-cols-2 2xl:grid-cols-3">
      <div className="lg:col-span-2">
        <Panel title="Acessos por dia" icon={ChartColumn}>
          <DailyChart days={stats.by_day} />
        </Panel>
      </div>
      {side ?? places}
      {side && places}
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
      {!side && campaigns}
      <div className={heatmapSpan}>
        <Panel title="Horários de pico" icon={Clock}>
          <HourHeatmap hours={stats.by_hour} />
        </Panel>
      </div>
      {side && campaigns}
    </div>
  )
}
