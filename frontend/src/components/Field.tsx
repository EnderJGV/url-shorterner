import type { ReactNode } from 'react'

interface FieldProps {
  id: string
  label: string
  hint: string
  error?: string
  children: ReactNode
}

/** O campo deve usar aria-describedby={`${id}-note`}. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      <p id={`${id}-note`} className={`text-sm empty:hidden ${error ? 'text-danger' : 'text-muted'}`}>
        {error ?? hint}
      </p>
    </div>
  )
}
