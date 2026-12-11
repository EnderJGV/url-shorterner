import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  icon: LucideIcon
  title: string
  children: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, children, action }: Props) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <span className="bg-accent-soft text-accent flex size-12 items-center justify-center rounded-full">
        <Icon size={22} aria-hidden />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="text-muted mt-1 max-w-sm text-sm text-pretty">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
