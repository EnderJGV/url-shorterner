import { ChevronRight } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import type { Stats } from '../api/links'
import { formatClicks, formatNumber } from '../format'

const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
const averageFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

// Sem o horário, o navegador leria a data em UTC e poderia mostrar o dia anterior
const parse = (date: string) => new Date(`${date}T00:00`)

/** Metade do topo do eixo: sempre inteira e redonda. */
export function axisStep(max: number) {
  const half = Math.max(max / 2, 1)
  const magnitude = 10 ** Math.floor(Math.log10(half))
  return [1, 2, 3, 5, 10].map((n) => n * magnitude).find((step) => step >= half)!
}

export function DailyChart({ days }: { days: Stats['by_day'] }) {
  const [selected, setSelected] = useState<number | null>(null)
  const last = days.length - 1
  // Trocar o período pode deixar a seleção fora do gráfico
  const active = selected === null ? null : Math.min(selected, last)
  const step = axisStep(Math.max(...days.map((day) => day.clicks)))
  const top = step * 2

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setSelected(null)
    const current = active ?? last
    const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSelected(Math.min(Math.max(next, 0), last))
  }

  const best = days.reduce((max, day) => (day.clicks > max.clicks ? day : max))
  const average = days.reduce((sum, day) => sum + day.clicks, 0) / days.length
  const position = active === null ? 0 : ((active + 0.5) / days.length) * 100

  return (
    <div>
      <p className="text-muted -mt-2 mb-9 text-sm">
        Média de <strong className="text-ink font-medium">{averageFormat.format(average)} por dia</strong>. Melhor dia:{' '}
        <strong className="text-ink font-medium">
          {shortDate.format(parse(best.date))} ({formatNumber(best.clicks)})
        </strong>
      </p>
      <div className="flex gap-3 pt-3">
        <div className="text-muted relative w-8 shrink-0 text-right text-xs tabular-nums" aria-hidden>
          {[top, step, 0].map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>
              {formatNumber(tick)}
            </span>
          ))}
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label="Gráfico de acessos por dia. Use as setas para ver cada dia."
          onKeyDown={onKeyDown}
          onFocus={() => setSelected((current) => current ?? last)}
          onBlur={() => setSelected(null)}
          onPointerLeave={() => setSelected(null)}
          className="relative h-48 min-w-0 flex-1"
        >
          {[top, step, 0].map((tick) => (
            <div
              key={tick}
              className="border-line absolute inset-x-0 border-t"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {days.map((day, index) => (
              <div
                key={day.date}
                onPointerEnter={() => setSelected(index)}
                onPointerDown={() => setSelected(index)}
                className={`flex h-full min-w-0 flex-1 items-end justify-center px-px ${index === active ? 'bg-accent-soft' : ''}`}
              >
                <div
                  className="bg-chart w-full max-w-6 rounded-t transition-[height] duration-300"
                  style={{ height: `${(day.clicks / top) * 100}%`, minHeight: day.clicks ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
          <div aria-live="polite">
            {active !== null && (
              // O deslocamento proporcional mantém a dica dentro do gráfico nas pontas
              <div
                className="border-line bg-surface pointer-events-none absolute shadow-sm bottom-full mb-1.5 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap"
                style={{ left: `${position}%`, transform: `translateX(-${position}%)` }}
              >
                <p className="font-semibold">{formatClicks(days[active]!.clicks)}</p>
                <p className="text-muted">{longDate.format(parse(days[active]!.date))}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="text-muted mt-2 flex justify-between pl-11 text-xs" aria-hidden>
        {[0, Math.floor(last / 2), last].map((index) => (
          <span key={index}>{shortDate.format(parse(days[index]!.date))}</span>
        ))}
      </div>

      <details className="group mt-5 text-sm">
        <summary className="text-muted hover:text-ink inline-flex cursor-pointer list-none items-center gap-1.5 font-medium select-none [&::-webkit-details-marker]:hidden">
          <ChevronRight size={16} className="transition-transform group-open:rotate-90" aria-hidden />
          Ver em tabela
        </summary>
        <div className="border-line mt-3 max-h-72 overflow-y-auto rounded-lg border">
          <table className="w-full tabular-nums">
            <thead className="bg-bg text-muted sticky top-0 text-left text-xs tracking-wide uppercase">
              <tr>
                <th className="px-4 py-2.5 font-medium">Dia</th>
                <th className="w-1/2 px-4 py-2.5 font-medium">
                  <span className="sr-only">Proporção</span>
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Acessos</th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {[...days].reverse().map((day) => (
                <tr key={day.date} className="hover:bg-bg/60">
                  <td className="px-4 py-2.5 whitespace-nowrap">{longDate.format(parse(day.date))}</td>
                  <td className="px-4 py-2.5" aria-hidden>
                    <div className="bg-line h-1.5 rounded-full">
                      <div
                        className="bg-chart h-full rounded-full"
                        style={{ width: `${(day.clicks / Math.max(best.clicks, 1)) * 100}%` }}
                      />
                    </div>
                  </td>
                  <td className={`px-4 py-2.5 text-right ${day.clicks ? 'font-medium' : 'text-muted'}`}>
                    {formatNumber(day.clicks)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
