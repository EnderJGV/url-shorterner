import { useT } from '../i18n'
import type { LinkDetails } from '../api/links'

const STATUS = {
  active: { label: 'Ativo', style: 'bg-success-soft text-success' },
  paused: { label: 'Pausado', style: 'bg-warning-soft text-warning' },
  expired: { label: 'Expirado', style: 'bg-danger-soft text-danger' },
  scheduled: { label: 'Agendado', style: 'bg-accent-soft text-accent' },
}

export function LinkStatus({ status }: { status: LinkDetails['status'] }) {
  const t = useT()
  const { label, style } = STATUS[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${style}`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(label)}
    </span>
  )
}
