import { useT } from '../i18n'
import type { LinkDetails } from '../api/links'
import { formatNumber } from '../format'

export type StatusFilterValue = 'all' | LinkDetails['status']

const OPTIONS: { value: StatusFilterValue; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'paused', label: 'Pausados' },
  { value: 'expired', label: 'Expirados' },
]

interface Props {
  links: LinkDetails[]
  value: StatusFilterValue
  onChange: (value: StatusFilterValue) => void
}

/** Abas que filtram a lista por status, com quantos links há em cada uma. */
export function StatusFilter({ links, value, onChange }: Props) {
  const t = useT()
  const count = (status: StatusFilterValue) =>
    status === 'all' ? links.length : links.filter((link) => link.status === status).length

  return (
    <div role="group" aria-label="Filtrar por status" className="-mb-px flex w-full overflow-x-auto [scrollbar-width:none] sm:w-auto">
      {OPTIONS.map(({ value: option, label }) => {
        const selected = option === value
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            aria-label={`${t(label)}: ${count(option)}`}
            onClick={() => onChange(option)}
            className={`flex h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
              selected ? 'border-accent text-ink' : 'text-muted hover:text-ink border-transparent'
            }`}
          >
            {t(label)}
            <span
              className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums ${
                selected ? 'bg-accent text-on-accent' : 'bg-line text-muted'
              }`}
            >
              {formatNumber(count(option))}
            </span>
          </button>
        )
      })}
    </div>
  )
}
