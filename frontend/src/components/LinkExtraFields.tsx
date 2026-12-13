import { useQuery } from '@tanstack/react-query'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { listTags } from '../api/links'
import { getDomains } from '../api/workspaces'
import type { LinkFormValues } from '../schemas/link'
import { Field } from './Field'
import { useCurrentWorkspace } from './WorkspaceSwitcher'

interface Props {
  register: UseFormRegister<LinkFormValues>
  errors: FieldErrors<LinkFormValues>
  prefix?: string
  /** Ao editar: o link já tem senha */
  hasPassword?: boolean
}

/** Tags, domínio, senha, início e página alternativa: iguais ao criar e ao editar. */
export function LinkExtraFields({ register, errors, prefix = '', hasPassword = false }: Props) {
  const workspace = useCurrentWorkspace()
  const tags = useQuery({ queryKey: ['tags'], queryFn: ({ signal }) => listTags(signal) })
  const domains = useQuery({
    queryKey: ['domains', workspace?.id],
    queryFn: ({ signal }) => getDomains(workspace!.id, signal),
    enabled: Boolean(workspace),
  })
  const verified = domains.data?.filter((domain) => domain.verified) ?? []
  const id = (name: keyof LinkFormValues) => `${prefix}${name}`
  const field = (name: keyof LinkFormValues) => ({
    id: id(name),
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `${id(name)}-note`,
    ...register(name),
  })

  return (
    <>
      <div className="sm:col-span-2">
        <Field id={id('tags')} label="Tags" hint="Separe por vírgula, como: promo, instagram." error={errors.tags?.message}>
          <input {...field('tags')} type="text" autoComplete="off" list={`${id('tags')}-options`} className="field" />
          <datalist id={`${id('tags')}-options`}>
            {tags.data?.map((tag) => <option key={tag.id} value={tag.name} />)}
          </datalist>
        </Field>
      </div>
      {verified.length > 0 && (
        <Field id={id('domain')} label="Domínio" hint="O domínio que aparece no link curto." error={errors.domain?.message}>
          <select {...field('domain')} className="field">
            <option value="">Domínio padrão</option>
            {verified.map((domain) => (
              <option key={domain.id} value={domain.hostname}>{domain.hostname}</option>
            ))}
          </select>
        </Field>
      )}
      <Field
        id={id('starts_at')}
        label="Começa em"
        hint="Antes disso, o link mostra que ainda não está disponível."
        error={errors.starts_at?.message}
      >
        <input {...field('starts_at')} type="datetime-local" className="field" />
      </Field>
      <Field
        id={id('password')}
        label="Senha"
        hint={hasPassword ? 'Tem senha. Deixe vazio para manter a atual.' : 'Quem acessar precisa digitar a senha.'}
        error={errors.password?.message}
      >
        <input {...field('password')} type="password" autoComplete="new-password" className="field" />
        {hasPassword && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register('remove_password')} className="accent-accent size-4" /> Remover a senha
          </label>
        )}
      </Field>
      <Field
        id={id('fallback_url')}
        label="Se estiver indisponível, ir para"
        hint="Para quando o link estiver pausado, expirado ou antes do início."
        error={errors.fallback_url?.message}
      >
        <input {...field('fallback_url')} type="url" autoComplete="off" placeholder="https://exemplo.com/encerrado" className="field" />
      </Field>
    </>
  )
}
