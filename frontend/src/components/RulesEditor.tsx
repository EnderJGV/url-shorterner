import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import type { RuleKind } from '../api/links'
import type { LinkFormValues } from '../schemas/link'

const KINDS: { value: RuleKind; label: string }[] = [
  { value: 'os', label: 'Sistema' },
  { value: 'device', label: 'Aparelho' },
  { value: 'country', label: 'País' },
  { value: 'language', label: 'Idioma' },
  { value: 'ab', label: 'Teste A/B' },
]
const CHOICES: Partial<Record<RuleKind, { value: string; label: string }[]>> = {
  os: [
    { value: 'ios', label: 'iPhone e iPad (iOS)' },
    { value: 'android', label: 'Android' },
    { value: 'windows', label: 'Windows' },
    { value: 'macos', label: 'macOS' },
    { value: 'linux', label: 'Linux' },
  ],
  device: [
    { value: 'mobile', label: 'Celular' },
    { value: 'tablet', label: 'Tablet' },
    { value: 'desktop', label: 'Computador' },
  ],
}

interface Props {
  control: Control<LinkFormValues>
  register: UseFormRegister<LinkFormValues>
  errors: FieldErrors<LinkFormValues>
  watchRules: LinkFormValues['rules']
  prefix: string
}

/** Destinos alternativos: a primeira regra que bate decide. Sem nenhuma, vale o teste A/B ou o destino principal. */
export function RulesEditor({ control, register, errors, watchRules, prefix }: Props) {
  const { fields, append, remove } = useFieldArray({ control, name: 'rules' })
  const abTotal = watchRules.filter((rule) => rule.kind === 'ab').reduce((sum, rule) => sum + (Number(rule.weight) || 0), 0)

  return (
    <fieldset className="space-y-3 sm:col-span-2">
      <legend className="text-sm font-medium">Destinos por público</legend>
      <p className="text-muted text-sm text-pretty">
        Mande cada pessoa para um endereço diferente, como a App Store no iPhone. A primeira regra que bater vale. No teste
        A/B, cada variante recebe a porcentagem escolhida, e o destino principal fica com o resto
        {abTotal > 0 && ` (${Math.max(100 - abTotal, 0)}%)`}.
      </p>
      {fields.map((field, index) => {
        const kind = watchRules[index]?.kind ?? field.kind
        const error = errors.rules?.[index]
        const choices = CHOICES[kind]
        return (
          <div key={field.id} className="border-line grid gap-2 rounded-lg border p-3 sm:grid-cols-[9rem_10rem_minmax(0,1fr)_auto] sm:items-start">
            <select {...register(`rules.${index}.kind`)} aria-label={`Tipo da regra ${index + 1}`} className="field h-10 text-sm">
              {KINDS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            {kind === 'ab' ? (
              <label className="relative">
                <span className="sr-only">Porcentagem da regra {index + 1}</span>
                <input {...register(`rules.${index}.weight`)} inputMode="numeric" placeholder="50" className="field h-10 pr-8 text-sm" aria-invalid={Boolean(error?.weight)} />
                <span className="text-muted pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">%</span>
              </label>
            ) : choices ? (
              <select {...register(`rules.${index}.value`)} aria-label={`Valor da regra ${index + 1}`} className="field h-10 text-sm" aria-invalid={Boolean(error?.value)}>
                <option value="">Escolha…</option>
                {choices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            ) : (
              <input
                {...register(`rules.${index}.value`)}
                aria-label={`Valor da regra ${index + 1}`}
                placeholder={kind === 'country' ? 'BR' : 'pt, en, es…'}
                maxLength={kind === 'country' ? 2 : 10}
                className="field h-10 text-sm uppercase"
                aria-invalid={Boolean(error?.value)}
              />
            )}
            <input
              {...register(`rules.${index}.url`)}
              type="url"
              aria-label={`Destino da regra ${index + 1}`}
              placeholder="https://…"
              className="field h-10 text-sm"
              aria-invalid={Boolean(error?.url)}
            />
            <button type="button" onClick={() => remove(index)} aria-label={`Remover regra ${index + 1}`} className="btn-icon">
              <Trash2 size={16} aria-hidden />
            </button>
            {(error?.value || error?.url || error?.weight) && (
              <p className="text-danger text-sm sm:col-span-4">{error.value?.message ?? error.weight?.message ?? error.url?.message}</p>
            )}
          </div>
        )
      })}
      {errors.rules?.root?.message && <p className="text-danger text-sm">{errors.rules.root.message}</p>}
      {errors.rules?.message && <p className="text-danger text-sm">{errors.rules.message}</p>}
      {fields.length < 20 && (
        <button
          type="button"
          onClick={() => append({ kind: 'os', value: '', url: '', weight: '' }, { shouldFocus: false })}
          id={`${prefix}add-rule`}
          className="btn-quiet"
        >
          <Plus size={15} aria-hidden /> Adicionar regra
        </button>
      )}
    </fieldset>
  )
}
