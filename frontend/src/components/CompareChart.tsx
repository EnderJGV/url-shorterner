import { useState, type MouseEvent } from 'react'
import type { CompareSeries } from '../api/links'
import { formatNumber } from '../format'
import { axisStep } from './DailyChart'

const WIDTH = 800
const HEIGHT = 260
const PAD = { top: 12, right: 12, bottom: 28, left: 44 }
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
export const seriesColor = (index: number) => `var(--series-${index + 1})`

/** Uma linha por link, na mesma escala. Passe o mouse para ver o valor de todos no dia. */
export function CompareChart({ series }: { series: CompareSeries[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const days = series[0]?.by_day ?? []
  const step = axisStep(Math.max(1, ...series.flatMap((item) => item.by_day.map((point) => point.clicks))))
  const top = step * 2
  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (index: number) => PAD.left + (days.length <= 1 ? plotW / 2 : (index / (days.length - 1)) * plotW)
  const y = (value: number) => PAD.top + plotH - (value / top) * plotH
  const labelEvery = Math.ceil(days.length / 8)

  const move = (event: MouseEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    setHover(Math.max(0, Math.min(days.length - 1, Math.round(ratio * (days.length - 1)))))
  }

  return (
    <div>
      {/* Legenda sempre visível: a cor nunca é a única pista */}
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Legenda">
        {series.map((item, index) => (
          <li key={item.code} className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full" style={{ background: seriesColor(index) }} aria-hidden />
            <span className="font-mono">/{item.code}</span>
            <span className="text-muted tabular-nums">{formatNumber(item.total)}</span>
          </li>
        ))}
      </ul>
      <div className="relative">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label="Acessos por dia de cada link comparado">
          {[0, step, top].map((value) => (
            <g key={value}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} className="stroke-line" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px] tabular-nums">
                {formatNumber(value)}
              </text>
            </g>
          ))}
          {days.map((point, index) =>
            index % labelEvery === 0 ? (
              <text key={point.date} x={x(index)} y={HEIGHT - 8} textAnchor="middle" className="fill-muted text-[11px]">
                {day.format(new Date(point.date))}
              </text>
            ) : null,
          )}
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} className="stroke-muted" strokeWidth={1} strokeDasharray="3 3" />
          )}
          {series.map((item, index) => (
            <g key={item.code}>
              <polyline
                points={item.by_day.map((point, i) => `${x(i)},${y(point.clicks)}`).join(' ')}
                fill="none"
                stroke={seriesColor(index)}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {hover !== null && item.by_day[hover] && (
                <circle cx={x(hover)} cy={y(item.by_day[hover]!.clicks)} r={4} fill={seriesColor(index)} className="stroke-surface" strokeWidth={2} />
              )}
            </g>
          ))}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onMouseMove={move}
            onMouseLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null && days[hover] && (
          <div
            role="tooltip"
            className="card pointer-events-none absolute top-2 z-10 min-w-40 px-3 py-2 text-sm shadow-lg"
            style={{
              left: `${(x(hover) / WIDTH) * 100}%`,
              transform: hover > days.length / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
            }}
          >
            <p className="text-muted mb-1 text-xs">{day.format(new Date(days[hover]!.date))}</p>
            {series.map((item, index) => (
              <p key={item.code} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: seriesColor(index) }} aria-hidden />
                  <span className="font-mono">/{item.code}</span>
                </span>
                <span className="font-medium tabular-nums">{formatNumber(item.by_day[hover]?.clicks ?? 0)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-4 text-sm">
        <summary className="text-muted hover:text-ink cursor-pointer">Ver em tabela</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="py-1 pr-4 font-medium">Dia</th>
                {series.map((item) => <th key={item.code} className="py-1 pr-4 font-mono font-medium">/{item.code}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((point, index) => (
                <tr key={point.date} className="border-line border-t">
                  <td className="py-1 pr-4">{day.format(new Date(point.date))}</td>
                  {series.map((item) => <td key={item.code} className="py-1 pr-4">{formatNumber(item.by_day[index]?.clicks ?? 0)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
