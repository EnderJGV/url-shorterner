import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getOverview, type StatsDays } from '../api/links'
import { ExportButton } from '../components/ExportButton'
import { Panel } from '../components/Panel'
import { RankedBars } from '../components/RankedBars'
import { PeriodPicker, QueryView, StatsCharts, Tiles } from '../components/StatsView'
import { formatShortDateTime, formatNumber } from '../format'
import { routes } from '../hooks/useHashRoute'

export function DashboardPage() {
  const [days, setDays] = useState<StatsDays>(30)
  const overview = useQuery({
    queryKey: ['overview', days],
    queryFn: ({ signal }) => getOverview(days, signal),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-muted mt-1 text-sm">Acessos de todos os seus links.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker value={days} onChange={setDays} />
          <ExportButton days={days} />
        </div>
      </div>

      <QueryView query={overview}>
        {(data) => (
          <>
            <Tiles
              items={[
                { label: 'Acessos no período', value: formatNumber(data.period_total) },
                { label: 'Acessos no total', value: formatNumber(data.total) },
                { label: 'Links ativos', value: `${formatNumber(data.links_active)} de ${formatNumber(data.links_total)}` },
                { label: 'Último acesso', value: data.last_access ? formatShortDateTime(data.last_access) : 'Nenhum' },
              ]}
            />
            <StatsCharts stats={data}>
              <Panel title="Links mais acessados">
                <RankedBars
                  items={data.top_links.map(({ code, clicks }) => ({
                    label: `/${code}`,
                    clicks,
                    href: routes.link(code),
                  }))}
                  total={data.period_total}
                />
              </Panel>
            </StatsCharts>
          </>
        )}
      </QueryView>
    </>
  )
}
