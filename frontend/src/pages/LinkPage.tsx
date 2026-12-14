import { ActivityList } from '../components/ActivityList'
import { AlertsPanel } from '../components/AlertsPanel'
import { Panel } from '../components/Panel'
import { RankedBars } from '../components/RankedBars'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarClock, CalendarPlus, ExternalLink, History, MousePointerClick, SearchX, Split, Users } from 'lucide-react'
import { useState } from 'react'
import { ApiError, getLink, getLinkStats, type StatsPeriod } from '../api/links'
import { CampaignButton } from '../components/CampaignButton'
import { CopyButton } from '../components/CopyButton'
import { EmptyState } from '../components/EmptyState'
import { ExportButton } from '../components/ExportButton'
import { LinkActions } from '../components/LinkActions'
import { LinkStatus } from '../components/LinkStatus'
import { QrButton } from '../components/QrButton'
import { QueryView, StatsSkeleton } from '../components/QueryView'
import { PeriodPicker } from '../components/PeriodPicker'
import { StatsCharts } from '../components/StatsCharts'
import { Tiles } from '../components/Tiles'
import { displayUrl, shortUrl } from '../config'
import { formatDate, formatNumber, formatShortDateTime } from '../format'
import { routes } from '../hooks/useHashRoute'

export function LinkPage({ code }: { code: string }) {
  const [period, setPeriod] = useState<StatsPeriod>({ days: 30 })
  const link = useQuery({ queryKey: ['links', code], queryFn: ({ signal }) => getLink(code, signal) })
  const stats = useQuery({
    queryKey: ['links', code, 'stats', period],
    queryFn: ({ signal }) => getLinkStats(code, period, signal),
    placeholderData: keepPreviousData,
  })
  const missing = link.error instanceof ApiError && link.error.status === 404

  const domain = link.data?.domain
  return (
    <>
      <a href={routes.links} className="text-muted hover:text-ink inline-flex items-center gap-1.5 text-sm font-medium">
        <ArrowLeft size={16} aria-hidden />
        Todos os links
      </a>

      <div className="mt-4 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-72">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-mono text-2xl font-semibold break-all">/{code}</h1>
            {link.data && <LinkStatus status={link.data.status} />}
          </div>
          {link.data && (
            <p className="text-muted mt-1 truncate text-sm" title={link.data.original_url}>
              {displayUrl(link.data.original_url)}
            </p>
          )}
        </div>
        {!missing && (
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <CopyButton text={shortUrl(code, domain)} />
            <QrButton code={code} domain={domain} />
            <CampaignButton code={code} domain={domain} />
            <a href={shortUrl(code, domain)} target="_blank" rel="noreferrer" className="btn-quiet max-sm:flex-1">
              <ExternalLink size={16} aria-hidden />
              Abrir
            </a>
          </div>
        )}
      </div>

      {missing ? (
        <EmptyState icon={SearchX} title="Este link não existe">
          Confira o código e tente de novo.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <PeriodPicker value={period} onChange={setPeriod} />
              <ExportButton period={period} code={code} />
            </div>
            {link.data && (
              <div className="flex flex-wrap gap-2 max-sm:w-full">
                <LinkActions link={link.data} onDeleted={() => window.location.assign(routes.links)} />
              </div>
            )}
          </div>
          <QueryView query={stats} skeleton={<StatsSkeleton />}>
            {(data) => (
              <>
                <Tiles
                  items={[
                    {
                      label: 'Acessos no período',
                      value: formatNumber(data.period_total),
                      icon: MousePointerClick,
                      compare: { current: data.period_total, previous: data.previous_total, days: data.by_day.length },
                    },
                    {
                  label: 'Visitantes únicos',
                  value: formatNumber(data.unique_visitors ?? 0),
                  icon: Users,
                  note: `Pessoas diferentes por dia, somadas. Acessos no total: ${formatNumber(data.total)}`,
                },
                    {
                      label: 'Último acesso',
                      value: data.last_access ? formatShortDateTime(data.last_access) : 'Nenhum',
                      icon: CalendarClock,
                    },
                    {
                      label: 'Criado em',
                      value: link.data ? formatDate(link.data.created_at) : '…',
                      icon: CalendarPlus,
                    },
                  ]}
                />
                <StatsCharts stats={data} />
                {(data.targets?.filter(({ target }) => target).length ?? 0) > 1 && (
                  <div className="mt-5">
                    <Panel title="Destinos servidos" icon={Split}>
                      <RankedBars
                        items={data.targets!.filter(({ target }) => target).map(({ target, clicks }) => ({ label: displayUrl(target!), clicks }))}
                        total={data.period_total}
                      />
                      <p className="text-muted mt-5 text-xs">Para quem cada acesso foi mandado: o destino principal, as regras ou as variantes do teste A/B.</p>
                    </Panel>
                  </div>
                )}
              </>
            )}
          </QueryView>
          <div className="mt-6 grid gap-5 *:h-full lg:grid-cols-2">
            <AlertsPanel code={code} />
            <Panel title="Histórico" icon={History}>
              <ActivityList code={code} limit={10} />
            </Panel>
          </div>
        </>
      )}
    </>
  )
}
