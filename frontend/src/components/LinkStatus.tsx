import type { LinkDetails } from '../api/links'

export function LinkStatus({ status }: { status: LinkDetails['status'] }) {
  const style = status === 'active' ? 'bg-accent-soft text-accent' : 'bg-danger-soft text-danger'
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${style}`}>
      {status === 'active' ? 'Ativo' : 'Expirado'}
    </span>
  )
}
