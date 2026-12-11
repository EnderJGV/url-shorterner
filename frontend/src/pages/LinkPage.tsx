import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { ApiError, getLink, getLinkStats, type StatsDays } from '../api/links'
import { CampaignButton } from '../components/CampaignButton'
import { CopyButton } from '../components/CopyButton'
import { ExportButton } from '../components/ExportButton'
import { LinkActions } from '../components/LinkActions'
import { LinkStatus } from '../components/LinkStatus'
import { QrButton } from '../components/QrButton'
import { PeriodPicker, QueryView, StatsCharts, Tiles } from '../components/StatsView'
import { displayUrl, shortUrl } from '../config'
import { formatDate, formatNumber, formatShortDateTime } from '../format'
import { routes } from '../hooks/useHashRoute'

export function LinkPage({ code }: { code: string }) {
  const [days, setDays] = useState<StatsDays>(30)
  const link = useQuery({ queryKey: ['links', code], queryFn: ({ signal }) => getLink(code, signal) })
  const stats = useQuery({
    queryKey: ['links', code, 'stats', days],
    queryFn: ({ signal }) => getLinkStats(code, days, signal),
    placeholderData: keepPreviousData,
  })
  const missing = link.error instanceof ApiError && link.error.status === 404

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
            <CopyButton text={shortUrl(code)} />
            <QrButton code={code} />
            <CampaignButton code={code} />
            <a href={shortUrl(code)} target="_blank" rel="noreferrer" className="btn-quiet max-sm:flex-1">
              <ExternalLink size={16} aria-hidden />
              Abrir
            </a>
          </div>
        )}
      </div>

      {missing ? (
        <p className="border-line text-muted rounded-xl border border-dashed px-4 py-14 text-center text-sm">
          Este link não existe. Confira o código e tente de novo.
        </p>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <PeriodPicker value={days} onChange={setDays} />
              <ExportButton days={days} code={code} />
            </div>
            {link.data && (
              <div className="flex flex-wrap gap-2 max-sm:w-full">
                <LinkActions link={link.data} onDeleted={() => window.location.assign(routes.links)} />
              </div>
            )}
          </div>
          <QueryView query={stats}>
            {(data) => (
              <>
                <Tiles
                  items={[
                    { label: 'Acessos no período', value: formatNumber(data.period_total) },
                    { label: 'Acessos no total', value: formatNumber(data.total) },
                    { label: 'Último acesso', value: data.last_access ? formatShortDateTime(data.last_access) : 'Nenhum' },
                    { label: 'Criado em', value: link.data ? formatDate(link.data.created_at) : '…' },
                  ]}
                />
                <StatsCharts stats={data} />
              </>
            )}
          </QueryView>
        </>
      )}
    </>
  )
}
