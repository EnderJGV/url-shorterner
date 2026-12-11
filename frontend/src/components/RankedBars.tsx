import { formatNumber } from '../format'

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

export interface RankedItem {
  label: string
  clicks: number
  href?: string
}

/** Barras comparadas com o total do período. O que ficou fora do ranking vira "Demais". */
export function RankedBars({ items, total }: { items: RankedItem[]; total: number }) {
  const rest = total - items.reduce((sum, item) => sum + item.clicks, 0)
  const rows: RankedItem[] = rest > 0 ? [...items, { label: 'Demais', clicks: rest }] : items

  return (
    <ul className="space-y-3.5">
      {rows.map(({ label, clicks, href }) => (
        <li key={href ?? label}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            {href ? (
              <a href={href} className="min-w-0 font-mono break-all underline-offset-4 hover:underline">
                {label}
              </a>
            ) : (
              <span className="min-w-0 break-words">{label}</span>
            )}
            <span className="shrink-0 tabular-nums">
              <span className="font-medium">{formatNumber(clicks)}</span>{' '}
              <span className="text-muted inline-block w-10 text-right">{percent.format(clicks / total)}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2" aria-hidden>
            <div className="bg-accent h-full min-w-0.5 rounded-r" style={{ width: `${(clicks / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
