import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CalendarClock, Link2, MousePointerClick, Trophy, Users } from 'lucide-react'
import { useState } from 'react'
import { getOverview, type StatsPeriod } from '../api/links'
import { ExportButton } from '../components/ExportButton'
import { Panel } from '../components/Panel'
import { RankedBars } from '../components/RankedBars'
import { QueryView, StatsSkeleton } from '../components/QueryView'
import { PeriodPicker } from '../components/PeriodPicker'
import { StatsCharts } from '../components/StatsCharts'
import { Tiles } from '../components/Tiles'
import { WeeklyReportToggle } from '../components/WeeklyReportToggle'
import { formatShortDateTime, formatNumber } from '../format'
import { routes } from '../hooks/useHashRoute'
import { useT } from '../i18n'

export function DashboardPage({ name }: { name: string }) {
  const t = useT()
  const [period, setPeriod] = useState<StatsPeriod>({ days: 30 })
  const overview = useQuery({
    queryKey: ['overview', period],
    queryFn: ({ signal }) => getOverview(period, signal),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-muted mt-1 text-sm">{t('Olá, {name}. Veja como estão os seus links.', { name: name.split(' ')[0]! })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker value={period} onChange={setPeriod} />
          <ExportButton period={period} />
          <WeeklyReportToggle />
        </div>
      </div>

      <QueryView query={overview} skeleton={<StatsSkeleton />}>
        {(data) => (
          <>
            <Tiles
              items={[
                {
                  label: t('Acessos no período'),
                  value: formatNumber(data.period_total),
                  icon: MousePointerClick,
                  compare: { current: data.period_total, previous: data.previous_total, days: data.by_day.length },
                },
                {
                  label: t('Visitantes únicos'),
                  value: formatNumber(data.unique_visitors ?? 0),
                  icon: Users,
                  note: `Pessoas diferentes por dia, somadas. Acessos no total: ${formatNumber(data.total)}`,
                },
                {
                  label: t('Links ativos'),
                  value: `${formatNumber(data.links_active)} de ${formatNumber(data.links_total)}`,
                  icon: Link2,
                },
                {
                  label: t('Último acesso'),
                  value: data.last_access ? formatShortDateTime(data.last_access) : t('Nenhum'),
                  icon: CalendarClock,
                },
              ]}
            />
            <StatsCharts
              stats={data}
              side={
                <Panel title={t('Links mais acessados')} icon={Trophy}>
                  <RankedBars
                    items={data.top_links.map(({ code, clicks }) => ({
                      label: `/${code}`,
                      clicks,
                      href: routes.link(code),
                    }))}
                    total={data.period_total}
                  />
                </Panel>
              }
            />
          </>
        )}
      </QueryView>
    </>
  )
}
