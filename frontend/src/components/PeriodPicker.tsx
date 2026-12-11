import { CalendarRange } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { StatsDays, StatsPeriod } from '../api/links'

const PRESETS: StatsDays[] = [7, 30, 90]
const MAX_DAYS = 366 // mesmo limite da API

const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
// Sem o horário, o navegador leria a data em UTC e poderia mostrar o dia anterior
const parse = (date: string) => new Date(`${date}T00:00`)
const daysBetween = (start: string, end: string) => Math.round((parse(end).getTime() - parse(start).getTime()) / 864e5) + 1
const today = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const PILL =
  'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors'
const pill = (selected: boolean) =>
  `${PILL} ${selected ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-muted hover:text-ink hover:border-control'}`

interface Props {
  value: StatsPeriod
  onChange: (period: StatsPeriod) => void
}

/** Atalhos de 7, 30 e 90 dias e um período com datas escolhidas. */
export function PeriodPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const custom = 'start' in value

  return (
    <div role="group" aria-label="Período" className="relative flex flex-wrap items-center gap-2">
      {PRESETS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={!custom && value.days === days}
          onClick={() => onChange({ days })}
          className={pill(!custom && value.days === days)}
        >
          {days} dias
        </button>
      ))}
      <button
        type="button"
        aria-pressed={custom}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={pill(custom)}
      >
        <CalendarRange size={15} aria-hidden />
        {custom ? `${shortDate.format(parse(value.start))} a ${shortDate.format(parse(value.end))}` : 'Personalizado'}
      </button>
      {open && (
        <CustomRange
          initial={custom ? value : null}
          onApply={(period) => {
            onChange(period)
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

interface RangeProps {
  initial: { start: string; end: string } | null
  onApply: (period: StatsPeriod) => void
  onClose: () => void
}

function CustomRange({ initial, onApply, onClose }: RangeProps) {
  const ref = useRef<HTMLFormElement>(null)
  const [start, setStart] = useState(initial?.start ?? '')
  const [end, setEnd] = useState(initial?.end ?? today())
  const [error, setError] = useState<string | null>(null)

  // Fecha ao clicar fora ou com Esc
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(event.target as Node)) onClose()
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!start || !end) return setError('Escolha as duas datas.')
    if (start > end) return setError('A data inicial precisa vir antes da final.')
    if (daysBetween(start, end) > MAX_DAYS) return setError(`Escolha até ${MAX_DAYS} dias.`)
    onApply({ start, end })
  }

  return (
    <form
      ref={ref}
      onSubmit={submit}
      noValidate
      aria-label="Período personalizado"
      className="card animate-rise absolute top-full right-0 z-20 mt-2 w-72 space-y-4 p-4 shadow-xl max-sm:left-0"
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-medium">
          De
          <input
            type="date"
            value={start}
            max={end || undefined}
            onChange={(event) => setStart(event.target.value)}
            className="field mt-1.5 h-10 px-2 text-sm"
          />
        </label>
        <label className="text-sm font-medium">
          Até
          <input
            type="date"
            value={end}
            min={start || undefined}
            onChange={(event) => setEnd(event.target.value)}
            className="field mt-1.5 h-10 px-2 text-sm"
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-quiet">
          Cancelar
        </button>
        <button type="submit" className="btn-primary h-10 text-sm">
          Aplicar
        </button>
      </div>
    </form>
  )
}
