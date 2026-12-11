interface Props<T> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

export function Segmented<T extends string | number>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="border-line bg-surface inline-flex rounded-full border p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="text-muted hover:text-ink aria-pressed:bg-accent-soft aria-pressed:text-accent h-8 rounded-full px-3.5 text-sm font-medium transition-colors"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
