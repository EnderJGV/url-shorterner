import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { formatPercent } from '../format'

interface Tile {
  label: string
  value: string
  icon: LucideIcon
  /** Total do período anterior e do atual, para mostrar a variação. */
  compare?: { current: number; previous: number; days: number }
  /** Linha curta abaixo do número */
  note?: string
}

function Change({ current, previous, days }: NonNullable<Tile['compare']>) {
  // Sem acessos antes, não existe percentual
  if (previous === 0) return <p className="text-muted mt-1.5 text-xs">Sem acessos nos {days} dias anteriores</p>
  const change = (current - previous) / previous
  const [Icon, style] =
    change > 0
      ? ([TrendingUp, 'text-success'] as const)
      : change < 0
        ? ([TrendingDown, 'text-danger'] as const)
        : ([Minus, 'text-muted'] as const)
  return (
    <p className="text-muted mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs">
      <span className={`inline-flex items-center gap-1 font-medium ${style}`}>
        <Icon size={14} aria-hidden />
        {change > 0 && '+'}
        {formatPercent(change)}
      </span>
      em relação aos {days} dias anteriores
    </p>
  )
}

export function Tiles({ items }: { items: Tile[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon, compare, note }) => (
        <div key={label} className="card min-w-0 p-4 sm:p-5">
          <dt className="text-muted flex items-center justify-between gap-2 text-sm">
            {label}
            <Icon size={16} className="text-accent shrink-0" aria-hidden />
          </dt>
          <dd>
            <p className="mt-2 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{value}</p>
            {compare && <Change {...compare} />}
            {note && <p className="text-muted mt-1.5 text-xs">{note}</p>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
