import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { login, register as createAccount } from '../api/auth'
import { Field } from '../components/Field'
import { ShortenIllustration } from '../components/ShortenIllustration'
import { setUser } from '../queryClient'
import { loginSchema, registerSchema, type AuthValues } from '../schemas/auth'

type Mode = 'login' | 'register'

const TEXT = {
  login: { title: 'Entrar', submit: 'Entrar', question: 'Ainda não tem conta?', other: 'Criar conta' },
  register: { title: 'Criar conta', submit: 'Criar conta', question: 'Já tem conta?', other: 'Entrar' },
}

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const text = TEXT[mode]

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <header className="bg-sidebar text-sidebar-ink px-6 py-8 md:flex md:w-2/5 md:flex-col md:justify-between md:p-12">
        <p className="flex items-center gap-2.5 font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-7" />
          URL Shortener
        </p>
        <div className="py-10 max-md:hidden">
          <ShortenIllustration />
        </div>
        <div className="max-md:hidden">
          <p className="max-w-sm text-4xl font-semibold tracking-tight text-balance">Links curtos, do seu jeito.</p>
          <p className="text-sidebar-muted mt-4 max-w-sm text-pretty">
            Troque o destino quando quiser, defina quando cada link expira e acompanhe os acessos.
          </p>
        </div>
      </header>
      <main className="flex flex-1 justify-center px-4 py-10 md:items-center">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <AuthForm key={mode} mode={mode} />
          <p className="text-muted mt-6 text-sm">
            {text.question}{' '}
            <button
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="text-accent font-medium underline-offset-4 hover:underline"
            >
              {text.other}
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}

function AuthForm({ mode }: { mode: Mode }) {
  const isNew = mode === 'register'
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState } = useForm<AuthValues>({
    resolver: zodResolver(isNew ? registerSchema : loginSchema),
    defaultValues: { name: '', email: '', password: '' },
  })
  const { errors } = formState

  const mutation = useMutation({
    mutationFn: ({ name, email, password }: AuthValues) =>
      isNew ? createAccount({ name, email, password }) : login({ email, password }),
    networkMode: 'always',
    onSuccess: (user) => setUser(queryClient, user),
  })

  const field = (name: keyof AuthValues) => ({
    id: name,
    className: 'field',
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `${name}-note`,
    ...register(name),
  })

  return (
    <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="mt-6 space-y-5">
      {isNew && (
        <Field id="name" label="Nome" hint="" error={errors.name?.message}>
          <input {...field('name')} type="text" autoComplete="name" />
        </Field>
      )}
      <Field id="email" label="E-mail" hint="" error={errors.email?.message}>
        <input {...field('email')} type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </Field>
      <Field
        id="password"
        label="Senha"
        hint={isNew ? 'Pelo menos 8 caracteres.' : ''}
        error={errors.password?.message}
      >
        <input {...field('password')} type="password" autoComplete={isNew ? 'new-password' : 'current-password'} />
      </Field>
      {mutation.error && (
        <p role="alert" className="bg-danger-soft text-danger rounded-md px-3 py-2.5 text-sm">
          {mutation.error.message}
        </p>
      )}
      <button type="submit" disabled={mutation.isPending} className="btn-primary h-11 w-full">
        {mutation.isPending ? 'Aguarde…' : TEXT[mode].submit}
      </button>
    </form>
  )
}
