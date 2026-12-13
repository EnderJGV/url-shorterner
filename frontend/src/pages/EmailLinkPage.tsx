import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, LoaderCircle, LockKeyhole, Users } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { resetPassword, verifyEmail, type User } from '../api/auth'
import { acceptInvite, previewInvite } from '../api/workspaces'
import { QueryView } from '../components/QueryView'
import { ROLE_LABELS } from '../components/WorkspaceSwitcher'
import { useUser } from '../hooks/useAuth'
import { savePendingInvite } from '../pendingInvite'
import { Field } from '../components/Field'
import { routes, type TokenRoute } from '../hooks/useHashRoute'
import { setUser, switchWorkspace, USER_KEY } from '../queryClient'
import { newPasswordSchema } from '../schemas/auth'
import { AuthLayout, FormError, Strength, SubmitButton, WithIcon } from './AuthPage'

/** Páginas abertas pelos links enviados por e-mail. */
export function EmailLinkPage({ route }: { route: TokenRoute }) {
  return (
    <AuthLayout>
      <div className="card animate-rise p-6 sm:p-8">
        {route.page === 'reset-password' && <ResetPassword token={route.token} />}
        {route.page === 'verify-email' && <VerifyEmail token={route.token} />}
        {route.page === 'invite' && <AcceptInvite token={route.token} />}
      </div>
    </AuthLayout>
  )
}

const goHome = () => {
  window.location.hash = routes.dashboard
}

type NewPassword = { password: string; confirm: string }

function ResetPassword({ token }: { token: string }) {
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState, watch } = useForm<NewPassword>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  })
  const { errors } = formState
  const mutation = useMutation({
    mutationFn: ({ password }: NewPassword) => resetPassword(token, password),
    networkMode: 'always',
    onSuccess: (user) => {
      setUser(queryClient, user)
      goHome()
    },
  })

  const field = (name: keyof NewPassword) => ({
    id: name,
    type: 'password',
    autoComplete: 'new-password',
    className: 'field pl-10',
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `${name}-note`,
    ...register(name),
  })

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Nova senha</h1>
      <p className="text-muted mt-1.5 text-sm text-pretty">
        Crie uma nova senha. Por segurança, a conta sai de todos os outros aparelhos.
      </p>
      <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="mt-6 space-y-5">
        <Field id="password" label="Nova senha" hint="Pelo menos 8 caracteres." error={errors.password?.message}>
          <WithIcon icon={LockKeyhole}>
            <input {...field('password')} placeholder="Crie uma senha" />
          </WithIcon>
          <Strength password={watch('password')} />
        </Field>
        <Field id="confirm" label="Repita a senha" hint="" error={errors.confirm?.message}>
          <WithIcon icon={LockKeyhole}>
            <input {...field('confirm')} placeholder="Digite de novo" />
          </WithIcon>
        </Field>
        <FormError error={mutation.error} />
        <SubmitButton pending={mutation.isPending}>Salvar e entrar</SubmitButton>
      </form>
    </>
  )
}

function VerifyEmail({ token }: { token: string }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => verifyEmail(token),
    networkMode: 'always',
    onSuccess: (verified) => {
      // Se a conta confirmada é a que está conectada, o aviso some do painel
      const current = queryClient.getQueryData<User | null>(USER_KEY)
      if (current?.email === verified.email) queryClient.setQueryData(USER_KEY, verified)
    },
  })
  const started = useRef(false)

  useEffect(() => {
    // O link é de uso único: no modo estrito do React, o efeito roda duas vezes
    if (started.current) return
    started.current = true
    mutation.mutate()
  }, [mutation])

  if (mutation.isSuccess) {
    return (
      <div role="status" className="text-center">
        <CircleCheck size={40} aria-hidden className="text-success mx-auto" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">E-mail confirmado</h1>
        <p className="text-muted mt-1.5 text-sm">{mutation.data.email} está confirmado. Tudo pronto!</p>
        <button type="button" onClick={goHome} className="btn-primary mt-6 h-11 w-full">
          Continuar
        </button>
      </div>
    )
  }
  if (mutation.isError) {
    return (
      <div role="alert" className="text-center">
        <CircleAlert size={40} aria-hidden className="text-danger mx-auto" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Não foi possível confirmar</h1>
        <p className="text-muted mt-1.5 text-sm text-pretty">{mutation.error.message}</p>
        <p className="text-muted mt-1.5 text-sm text-pretty">Entre na sua conta para pedir um novo link.</p>
        <button type="button" onClick={goHome} className="btn-primary mt-6 h-11 w-full">
          Continuar
        </button>
      </div>
    )
  }
  return (
    <p role="status" className="text-muted flex items-center justify-center gap-2 py-8 text-sm">
      <LoaderCircle size={18} aria-hidden className="animate-spin" /> Confirmando seu e-mail…
    </p>
  )
}

function AcceptInvite({ token }: { token: string }) {
  const queryClient = useQueryClient()
  const preview = useQuery({ queryKey: ['invite', token], queryFn: ({ signal }) => previewInvite(token, signal), retry: false })
  const user = useUser().data
  const accept = useMutation({
    mutationFn: () => acceptInvite(token),
    networkMode: 'always',
    onSuccess: (workspace) => {
      switchWorkspace(queryClient, workspace.id)
      goHome()
    },
  })

  return (
    <QueryView query={preview}>
      {(invite) => (
        <div className="text-center">
          <Users size={40} aria-hidden className="text-accent mx-auto" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-balance">Convite para {invite.workspace}</h1>
          <p className="text-muted mt-1.5 text-sm text-pretty">
            {invite.invited_by ?? 'Alguém'} convidou {invite.email} para participar como{' '}
            {ROLE_LABELS[invite.role].toLowerCase()}.
          </p>
          {user ? (
            <>
              {user.email !== invite.email && (
                <p className="bg-warning-soft mt-4 rounded-md px-3 py-2.5 text-left text-sm text-pretty">
                  Você está conectado como {user.email}. Para aceitar, saia e entre com {invite.email}.
                </p>
              )}
              <div className="mt-6 text-left">
                <FormError error={accept.error} />
              </div>
              <button
                type="button"
                onClick={() => accept.mutate()}
                disabled={accept.isPending || user.email !== invite.email}
                className="btn-primary mt-3 h-11 w-full"
              >
                {accept.isPending ? 'Entrando…' : 'Aceitar convite'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                savePendingInvite(token)
                goHome()
              }}
              className="btn-primary mt-6 h-11 w-full"
            >
              Entrar ou criar conta
            </button>
          )}
        </div>
      )}
    </QueryView>
  )
}
