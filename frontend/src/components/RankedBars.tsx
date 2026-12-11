import { CircleQuestionMark, type LucideIcon } from 'lucide-react'
import { formatNumber, formatPercent } from '../format'

export interface RankedItem {
  label: string
  clicks: number
  href?: string
  icon?: LucideIcon
  /** Código do país, como BR, para mostrar a bandeira. Nulo é país desconhecido. */
  flag?: string | null
}

/** Barras comparadas com o total do período. O que ficou fora do ranking vira "Demais". */
export function RankedBars({ items, total }: { items: RankedItem[]; total: number }) {
  const rest = total - items.reduce((sum, item) => sum + item.clicks, 0)
  const rows: RankedItem[] = rest > 0 ? [...items, { label: 'Demais', clicks: rest }] : items

  return (
    <ul className="space-y-3.5">
      {rows.map(({ label, clicks, href, icon: Icon, flag }) => (
        <li key={href ?? label}>
          <div className="flex items-center justify-between gap-4 text-sm">
            {href ? (
              <a href={href} className="min-w-0 font-mono break-all underline-offset-4 hover:underline">
                {label}
              </a>
            ) : (
              <span className="flex min-w-0 items-center gap-2 break-words">
                {flag ? (
                  <span
                    className={`fi fi-${flag.toLowerCase()} shrink-0 rounded-xs text-base shadow-[0_0_0_1px_var(--line)]`}
                    aria-hidden
                  />
                ) : flag === null ? (
                  <CircleQuestionMark size={16} className="text-muted mx-0.5 shrink-0" aria-hidden />
                ) : (
                  Icon && <Icon size={16} className="text-muted shrink-0" aria-hidden />
                )}
                {label}
              </span>
            )}
            <span className="shrink-0 tabular-nums">
              <span className="font-medium">{formatNumber(clicks)}</span>{' '}
              <span className="text-muted inline-block w-10 text-right">{formatPercent(clicks / total)}</span>
            </span>
          </div>
          <div className="bg-bg mt-1.5 h-2 rounded-r" aria-hidden>
            <div
              className="bg-chart h-full min-w-0.5 rounded-r transition-[width] duration-300"
              style={{ width: `${(clicks / total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
