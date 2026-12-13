import { useQuery } from '@tanstack/react-query'
import { useWatch, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { listTags } from '../api/links'
import { getDomains } from '../api/workspaces'
import type { LinkFormValues } from '../schemas/link'
import { Field } from './Field'
import { RulesEditor } from './RulesEditor'
import { useCurrentWorkspace } from './WorkspaceSwitcher'

interface Props {
  register: UseFormRegister<LinkFormValues>
  control: Control<LinkFormValues>
  errors: FieldErrors<LinkFormValues>
  prefix?: string
  /** Ao editar: o link já tem senha */
  hasPassword?: boolean
}

/** Tags, domínio, senha, início e página alternativa: iguais ao criar e ao editar. */
export function LinkExtraFields({ register, control, errors, prefix = '', hasPassword = false }: Props) {
  const rules = useWatch({ control, name: 'rules' })
  const redirectType = useWatch({ control, name: 'redirect_type' })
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
      <RulesEditor control={control} register={register} errors={errors} watchRules={rules} prefix={prefix} />
      <fieldset className="grid gap-5 sm:col-span-2 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-medium">Prévia no WhatsApp e nas redes sociais</legend>
        <p className="text-muted -mt-2 text-sm text-pretty sm:col-span-2">
          Com um título, quem compartilhar o link vê este cartão no lugar do cartão do destino.
        </p>
        <Field id={id('og_title')} label="Título" hint="" error={errors.og_title?.message}>
          <input {...field('og_title')} type="text" maxLength={200} className="field" />
        </Field>
        <Field id={id('og_image')} label="Imagem" hint="Endereço de uma imagem, de preferência 1200 × 630." error={errors.og_image?.message}>
          <input {...field('og_image')} type="url" placeholder="https://…/capa.png" className="field" />
        </Field>
        <div className="sm:col-span-2">
          <Field id={id('og_description')} label="Descrição" hint="" error={errors.og_description?.message}>
            <textarea {...field('og_description')} rows={2} maxLength={500} className="field h-auto py-2" />
          </Field>
        </div>
      </fieldset>
      <Field
        id={id('redirect_type')}
        label="Tipo de redirecionamento"
        hint={['301', '308'].includes(redirectType) ? 'Permanente: o navegador guarda o destino, e trocar depois pode não ter efeito para quem já acessou.' : 'Temporário: o destino pode ser trocado a qualquer hora.'}
        error={errors.redirect_type?.message}
      >
        <select {...field('redirect_type')} className="field">
          <option value="307">307 · temporário (recomendado)</option>
          <option value="302">302 · temporário</option>
          <option value="301">301 · permanente</option>
          <option value="308">308 · permanente</option>
        </select>
      </Field>
    </>
  )
}
