import type { LinkDetails } from '../api/links'

const STATUS = {
  active: { label: 'Ativo', style: 'bg-accent-soft text-accent' },
  paused: { label: 'Pausado', style: 'bg-line text-ink' },
  expired: { label: 'Expirado', style: 'bg-danger-soft text-danger' },
}

export function LinkStatus({ status }: { status: LinkDetails['status'] }) {
  const { label, style } = STATUS[status]
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${style}`}>{label}</span>
}
