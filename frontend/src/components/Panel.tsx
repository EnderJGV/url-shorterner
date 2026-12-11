import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  icon: LucideIcon
  action?: ReactNode
  children: ReactNode
}

export function Panel({ title, icon: Icon, action, children }: Props) {
  return (
    <section className="card h-full min-w-0 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-semibold">
          <Icon size={18} className="text-accent" aria-hidden />
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}
