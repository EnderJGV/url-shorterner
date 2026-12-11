import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, LoaderCircle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError, createLink, type Link, type LinkField } from '../api/links'
import { displayUrl, shortUrl } from '../config'
import { emptyForm, linkFormSchema, toPayload, type LinkFormValues } from '../schemas/link'

interface FieldProps {
  id: string
  label: string
  hint: string
  error?: string
  children: ReactNode
}

function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      <p id={`${id}-note`} className={`text-sm ${error ? 'text-danger' : 'text-muted'}`}>
        {error ?? hint}
      </p>
    </div>
  )
}

export function LinkForm({ onCreated }: { onCreated: (link: Link) => void }) {
  const [showOptions, setShowOptions] = useState(false)
  const { register, handleSubmit, reset, setError, formState } = useForm<LinkFormValues>({
    resolver: zodResolver(linkFormSchema),
    defaultValues: emptyForm,
  })
  const { errors } = formState

  const mutation = useMutation({
    mutationFn: createLink,
    // Sem isto, o React Query pausaria o envio quando o navegador se diz offline
    networkMode: 'always',
    onSuccess: (link) => {
      reset()
      setShowOptions(false)
      onCreated(link)
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return
      const fields = Object.entries(error.fields) as [LinkField, string][]
      for (const [field, message] of fields) setError(field, { message })
      if (fields.some(([field]) => field !== 'original_url')) setShowOptions(true)
    },
  })

  const onSubmit = handleSubmit(
    (values) => mutation.mutate(toPayload(values)),
    (invalid) => {
      if (invalid.custom_alias || invalid.expires_at || invalid.max_clicks) setShowOptions(true)
    },
  )

  const field = (name: LinkField) => ({
    id: name,
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `${name}-note`,
    ...register(name),
  })

  const { error } = mutation
  const isFieldError = error instanceof ApiError && Object.keys(error.fields).length > 0
  const generalError = isFieldError ? null : error?.message

  return (
    <form onSubmit={onSubmit} noValidate className="border-line bg-surface rounded-xl border p-4 sm:p-6">
      <label htmlFor="original_url" className="text-sm font-medium">
        URL original
      </label>
      <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <input
            {...field('original_url')}
            type="url"
            autoComplete="off"
            placeholder="https://exemplo.com/uma-pagina-com-endereco-bem-longo"
            className="field sm:h-12"
          />
          <p id="original_url-note" className="text-danger mt-1.5 text-sm empty:hidden">
            {errors.original_url?.message}
          </p>
        </div>
        <button type="submit" disabled={mutation.isPending} className="btn-primary h-11 shrink-0 sm:h-12">
          {mutation.isPending && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
          {mutation.isPending ? 'Encurtando…' : 'Encurtar'}
        </button>
      </div>

      <button
        type="button"
        aria-expanded={showOptions}
        aria-controls="options"
        onClick={() => setShowOptions(!showOptions)}
        className="text-muted hover:text-ink mt-3 -ml-1 inline-flex h-10 items-center gap-1.5 rounded-md px-1 text-sm font-medium"
      >
        <ChevronDown size={16} aria-hidden className={`transition-transform ${showOptions ? '' : '-rotate-90'}`} />
        Opções
      </button>

      <div id="options" hidden={!showOptions}>
        <div className="grid gap-5 pt-2 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              id="custom_alias"
              label="Final do link"
              hint="Deixe vazio para gerar um código."
              error={errors.custom_alias?.message}
            >
              <div className="flex min-w-0 items-stretch">
                <span className="border-control bg-bg text-muted flex max-w-1/2 items-center rounded-l-md border border-r-0 px-3 font-mono text-sm">
                  <span className="truncate">{displayUrl(shortUrl(''))}/</span>
                </span>
                <input
                  {...field('custom_alias')}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  placeholder="meu-link"
                  className="field rounded-l-none font-mono"
                />
              </div>
            </Field>
          </div>
          <Field
            id="expires_at"
            label="Expira em"
            hint="Deixe vazio para não expirar por data."
            error={errors.expires_at?.message}
          >
            <input {...field('expires_at')} type="datetime-local" className="field" />
          </Field>
          <Field
            id="max_clicks"
            label="Limite de cliques"
            hint="Deixe vazio para não ter limite."
            error={errors.max_clicks?.message}
          >
            <input {...field('max_clicks')} type="text" inputMode="numeric" autoComplete="off" className="field" />
          </Field>
        </div>
      </div>

      {generalError && (
        <p role="alert" className="bg-danger-soft text-danger mt-4 rounded-md px-3 py-2.5 text-sm">
          {generalError}
        </p>
      )}
    </form>
  )
}
