import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChartLine } from 'lucide-react'
import { useState } from 'react'
import { compareLinks, listLinks, type StatsPeriod } from '../api/links'
import { CompareChart, seriesColor } from '../components/CompareChart'
import { EmptyState } from '../components/EmptyState'
import { Panel } from '../components/Panel'
import { PeriodPicker } from '../components/PeriodPicker'
import { QueryView } from '../components/QueryView'
import { routes } from '../hooks/useHashRoute'

const MAX = 5

export function ComparePage({ codes }: { codes: string[] }) {
  const [period, setPeriod] = useState<StatsPeriod>({ days: 30 })
  const links = useQuery({ queryKey: ['links'], queryFn: ({ signal }) => listLinks(signal) })
  const chosen = codes.slice(0, MAX)
  const comparison = useQuery({
    queryKey: ['compare', chosen, period],
    queryFn: ({ signal }) => compareLinks(chosen, period, signal),
    enabled: chosen.length >= 2,
    placeholderData: keepPreviousData,
  })

  const toggle = (code: string) => {
    const next = chosen.includes(code) ? chosen.filter((item) => item !== code) : [...chosen, code]
    window.location.hash = routes.compare(next)
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comparar links</h1>
          <p className="text-muted mt-1 text-sm">Escolha de 2 a {MAX} links para ver os acessos lado a lado.</p>
        </div>
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>

      <QueryView query={links}>
        {(all) => (
          <fieldset className="mb-5 flex flex-wrap gap-2">
            <legend className="sr-only">Links comparados</legend>
            {all.map((link) => {
              const index = chosen.indexOf(link.code)
              const full = index < 0 && chosen.length >= MAX
              return (
                <label
                  key={link.code}
                  className={`border-line flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${index >= 0 ? 'bg-accent-soft border-accent' : ''} ${full ? 'opacity-50' : ''}`}
                >
                  <input type="checkbox" checked={index >= 0} disabled={full} onChange={() => toggle(link.code)} className="sr-only" />
                  {index >= 0 && <span className="size-2 rounded-full" style={{ background: seriesColor(index) }} aria-hidden />}
                  <span className="font-mono">/{link.code}</span>
                </label>
              )
            })}
          </fieldset>
        )}
      </QueryView>

      {chosen.length < 2 ? (
        <EmptyState icon={ChartLine} title="Escolha pelo menos 2 links">
          Marque os links acima. Na lista de links, também dá para marcar vários e clicar em Comparar.
        </EmptyState>
      ) : (
        <QueryView query={comparison}>
          {(series) => (
            <Panel title="Acessos por dia" icon={ChartLine}>
              <CompareChart series={series} />
            </Panel>
          )}
        </QueryView>
      )}
    </div>
  )
}
