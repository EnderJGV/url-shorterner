import { useState } from 'react'
import type { Stats } from '../api/links'
import { formatClicks } from '../format'

// Mesma ordem da API: 1 é segunda-feira
const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
// Quanto da cor do gráfico entra em cada faixa. A primeira é para zero acessos
const LEVELS = [0, 25, 45, 70, 100]

const shade = (level: number) =>
  level === 0 ? 'var(--line)' : `color-mix(in oklab, var(--chart) ${LEVELS[level]}%, var(--surface))`

const describe = (weekday: number, hour: number, clicks: number) =>
  `${WEEKDAYS[weekday - 1]}, das ${hour}h às ${hour + 1}h: ${formatClicks(clicks)}`

/** Dia da semana e hora com mais acessos, no horário do navegador. */
export function HourHeatmap({ hours }: { hours: Stats['by_hour'] }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const clicksAt = new Map(hours.map(({ weekday, hour, clicks }) => [`${weekday}-${hour}`, clicks]))
  const busiest = hours.reduce((best, item) => (item.clicks > best.clicks ? item : best))
  const level = (clicks: number) => Math.ceil((clicks / busiest.clicks) * (LEVELS.length - 1))

  return (
    <div>
      <p className="text-muted mb-4 min-h-10 text-sm sm:min-h-5">
        {hovered ?? (
          <>
            Pico:{' '}
            <strong className="text-ink font-medium">
              {describe(busiest.weekday, busiest.hour, busiest.clicks)}
            </strong>
          </>
        )}
      </p>
      <table className="w-full table-fixed border-separate border-spacing-0.5" onPointerLeave={() => setHovered(null)}>
        <caption className="sr-only">Acessos por dia da semana e hora</caption>
        <thead>
          <tr>
            <th className="w-9">
              <span className="sr-only">Dia</span>
            </th>
            {HOURS.map((hour) => (
              <th key={hour} scope="col" className="text-muted h-5 text-left text-xs font-normal whitespace-nowrap">
                {hour % 6 === 0 ? `${hour}h` : <span className="sr-only">{hour}h</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WEEKDAYS.map((name, index) => (
            <tr key={name}>
              <th scope="row" className="text-muted text-left text-xs font-normal">
                <span aria-hidden>{name.slice(0, 3)}</span>
                <span className="sr-only">{name}</span>
              </th>
              {HOURS.map((hour) => {
                const clicks = clicksAt.get(`${index + 1}-${hour}`) ?? 0
                const show = () => setHovered(describe(index + 1, hour, clicks))
                return (
                  <td
                    key={hour}
                    onPointerEnter={show}
                    onPointerDown={show}
                    className="hover:outline-ink h-6 rounded-sm p-0 hover:outline-2"
                    style={{ background: shade(level(clicks)) }}
                  >
                    <span className="sr-only">{clicks}</span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted mt-3 flex items-center justify-end gap-1 text-xs" aria-hidden>
        <span className="mr-1">Menos</span>
        {LEVELS.map((_, index) => (
          <span key={index} className="size-3 rounded-sm" style={{ background: shade(index) }} />
        ))}
        <span className="ml-1">Mais</span>
      </p>
    </div>
  )
}
