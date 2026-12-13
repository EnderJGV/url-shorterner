import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { ApiError, updateLink, type LinkDetails, type LinkField } from '../api/links'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { createLinkFormSchema, toChanges, toFormValues, type LinkFormValues } from '../schemas/link'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { LinkExtraFields } from './LinkExtraFields'
import { toast } from './Toaster'

export function EditLinkDialog({ link, onClose }: { link: LinkDetails; onClose: () => void }) {
  const refresh = useRefreshLinks()
  const initial = toFormValues(link)
  const { register, control, handleSubmit, setError, formState } = useForm<LinkFormValues>({
    resolver: zodResolver(createLinkFormSchema(initial.expires_at)),
    defaultValues: initial,
  })
  const { errors } = formState

  const mutation = useMutation({
    mutationFn: (values: LinkFormValues) => updateLink(link.code, toChanges(values, initial)),
    networkMode: 'always',
    onSuccess: () => {
      refresh()
      onClose()
      toast('Alterações salvas')
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return
      for (const [field, message] of Object.entries(error.fields)) setError(field as LinkField, { message })

    },
  })

  const field = (name: LinkField) => ({
    id: `edit-${name}`,
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `edit-${name}-note`,
    ...register(name),
  })

  const { error } = mutation
  const isFieldError = error instanceof ApiError && Object.keys(error.fields).length > 0

  return (
    <Dialog title={`Editar /${link.code}`} onClose={onClose}>
      <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="space-y-5">
        <Field
          id="edit-original_url"
          label="URL original"
          hint="O link curto e o QR code continuam os mesmos."
          error={errors.original_url?.message}
        >
          <input {...field('original_url')} type="url" autoComplete="off" className="field" />
        </Field>
        <Field
          id="edit-expires_at"
          label="Expira em"
          hint="Deixe vazio para não expirar por data."
          error={errors.expires_at?.message}
        >
          <input {...field('expires_at')} type="datetime-local" className="field" />
        </Field>
        <Field
          id="edit-max_clicks"
          label="Limite de cliques"
          hint={`Deixe vazio para não ter limite. Cliques até agora: ${link.clicks}.`}
          error={errors.max_clicks?.message}
        >
          <input {...field('max_clicks')} type="text" inputMode="numeric" autoComplete="off" className="field" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <LinkExtraFields register={register} control={control} errors={errors} prefix="edit-" hasPassword={link.has_password} />
        </div>

        {error && !isFieldError && (
          <p role="alert" className="bg-danger-soft text-danger rounded-md px-3 py-2.5 text-sm">
            {error.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-quiet">
            Cancelar
          </button>
          <button type="submit" disabled={mutation.isPending} className="btn-primary h-10 text-sm">
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
