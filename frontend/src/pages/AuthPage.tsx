import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowBigUp,
  ArrowLeft,
  ArrowRight,
  ChartColumn,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MailCheck,
  Moon,
  Pencil,
  QrCode,
  Sun,
  Timer,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { forgotPassword, login, register as createAccount } from '../api/auth'
import { Field } from '../components/Field'
import { useT } from '../i18n'
import { ShortenIllustration } from '../components/ShortenIllustration'
import { useTheme } from '../hooks/useTheme'
import { setUser } from '../queryClient'
import { forgotSchema, loginSchema, registerSchema, type AuthValues } from '../schemas/auth'

type Mode = 'login' | 'register'

const TEXT = {
  login: {
    tab: 'Entrar',
    title: 'Entrar',
    subtitle: 'Bem-vindo de volta! Entre para ver seus links e acessos.',
    submit: 'Entrar',
  },
  register: {
    tab: 'Criar conta',
    title: 'Criar conta',
    subtitle: 'Leva menos de um minuto. Depois é só colar a URL e encurtar.',
    submit: 'Criar conta',
  },
}

const FEATURES: { icon: LucideIcon; text: string }[] = [
  { icon: Pencil, text: 'Troque o destino sem mudar o link' },
  { icon: Timer, text: 'Expiração por data ou por número de acessos' },
  { icon: ChartColumn, text: 'Acessos por dia, país, aparelho e origem' },
  { icon: QrCode, text: 'QR Code pronto para imprimir' },
]

const MODES: Mode[] = ['login', 'register']

export function AuthPage() {
  const t = useT()
  const [mode, setMode] = useState<Mode>('login')
  const [forgot, setForgot] = useState(false)
  // O e-mail digitado continua lá quando se troca entre entrar e criar conta
  const email = useRef('')
  const tabs = useRef<Record<Mode, HTMLButtonElement | null>>({ login: null, register: null })
  const text = TEXT[mode]

  const onTabKey = (event: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = mode === 'login' ? 'register' : 'login'
    const target = event.key === 'Home' ? 'login' : event.key === 'End' ? 'register' : next
    setMode(target)
    tabs.current[target]?.focus()
  }

  if (forgot) {
    return (
      <AuthLayout>
        <div className="card animate-rise p-6 sm:p-8">
          <ForgotForm email={email} onBack={() => setForgot(false)} />
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
            <div className="card p-6 sm:p-8">
              <div
                role="tablist"
                aria-label="Acesso"
                className="bg-bg border-line grid grid-cols-2 rounded-lg border p-1"
              >
                {MODES.map((option) => (
                  <button
                    key={option}
                    ref={(element) => {
                      tabs.current[option] = element
                    }}
                    id={`tab-${option}`}
                    role="tab"
                    type="button"
                    aria-selected={mode === option}
                    aria-controls="auth-panel"
                    tabIndex={mode === option ? 0 : -1}
                    onClick={() => setMode(option)}
                    onKeyDown={onTabKey}
                    className="text-muted hover:text-ink aria-selected:bg-surface aria-selected:text-ink h-9 rounded-md text-sm font-medium transition-all aria-selected:shadow-(--card-shadow)"
                  >
                    {t(TEXT[option].tab)}
                  </button>
                ))}
              </div>

              <div id="auth-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} key={mode} className="animate-rise">
                <h1 className="mt-7 text-2xl font-semibold tracking-tight">{t(text.title)}</h1>
                <p className="text-muted mt-1.5 text-sm text-pretty">{t(text.subtitle)}</p>
                <AuthForm mode={mode} email={email} onForgot={() => setForgot(true)} />
              </div>
            </div>
            <p className="text-muted mt-6 text-center text-xs text-pretty">
              {t('A sessão usa um cookie HttpOnly e a senha é guardada com Argon2.')}
            </p>
    </AuthLayout>
  )
}

/** Painel da marca ao lado e o conteúdo centralizado: entrar, criar conta e os links enviados por e-mail. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col md:flex-row">
      <BrandPanel />
      <div className="absolute top-4 right-4 md:top-6 md:right-6">
        <ThemeButton />
      </div>
      <main className="flex flex-1 flex-col px-4 py-6 sm:px-8 md:py-12">
        <div className="flex flex-1 justify-center md:items-center">
          <div className="w-full max-w-md py-6">{children}</div>
        </div>
      </main>
    </div>
  )
}

function ForgotForm({ email, onBack }: { email: { current: string }; onBack: () => void }) {
  const t = useT()
  const { register, handleSubmit, formState, getValues } = useForm<{ email: string }>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: email.current },
  })
  const mutation = useMutation({
    mutationFn: ({ email }: { email: string }) => forgotPassword(email),
    networkMode: 'always',
  })
  const error = formState.errors.email?.message

  return (
    <>
      <button type="button" onClick={onBack} className="text-muted hover:text-ink flex items-center gap-1.5 text-sm">
        <ArrowLeft size={16} aria-hidden /> {t('Voltar para entrar')}
      </button>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">{t('Esqueci a senha')}</h1>
      {mutation.isSuccess ? (
        <div role="status" className="mt-4 space-y-3 text-sm text-pretty">
          <p className="bg-success-soft text-success flex items-start gap-2 rounded-md px-3 py-2.5">
            <MailCheck size={18} aria-hidden className="mt-px shrink-0" />
            Se houver uma conta com {getValues('email')}, enviamos um link para criar uma nova senha.
          </p>
          <p className="text-muted">O link vale por 1 hora. Não chegou? Confira o spam.</p>
        </div>
      ) : (
        <>
          <p className="text-muted mt-1.5 text-sm text-pretty">
            {t('Digite o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.')}
          </p>
          <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="mt-6 space-y-5">
            <Field id="forgot-email" label="E-mail" hint="" error={error}>
              <WithIcon icon={Mail}>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="voce@exemplo.com"
                  className="field pl-10"
                  aria-invalid={Boolean(error)}
                  aria-describedby="forgot-email-note"
                  {...register('email')}
                />
              </WithIcon>
            </Field>
            <FormError error={mutation.error} />
            <SubmitButton pending={mutation.isPending}>{t('Enviar link')}</SubmitButton>
          </form>
        </>
      )}
    </>
  )
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p role="alert" className="bg-danger-soft text-danger flex items-start gap-2 rounded-md px-3 py-2.5 text-sm">
      <CircleAlert size={18} aria-hidden className="mt-px shrink-0" />
      {error.message}
    </p>
  )
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  const t = useT()
  return (
    <button type="submit" disabled={pending} className="btn-primary group h-11 w-full">
      {pending ? (
        <>
          <LoaderCircle size={18} aria-hidden className="animate-spin" />
          {t('Aguarde…')}
        </>
      ) : (
        <>
          {children}
          <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  )
}

function BrandPanel() {
  const t = useT()
  return (
    <header className="bg-sidebar text-sidebar-ink relative isolate overflow-hidden px-6 py-6 md:flex md:w-[44%] md:max-w-2xl md:flex-col md:justify-between md:p-12">
      <div aria-hidden className="auth-glow absolute inset-0 -z-10" />
      <div aria-hidden className="auth-grid absolute inset-0 -z-10" />

      <p className="flex items-center gap-2.5 font-semibold tracking-tight">
        <img src="/favicon.svg" alt="" className="size-7" />
        URL Shortener
      </p>

      <div className="max-md:hidden">
        <p className="max-w-md text-4xl leading-tight font-semibold tracking-tight text-balance lg:text-5xl">
          {t('Links curtos,')} <span className="text-chart-on-dark">{t('do seu jeito.')}</span>
        </p>
        <p className="text-sidebar-muted mt-4 max-w-md text-pretty">
          {t('Crie, edite e acompanhe cada link em um só lugar.')}
        </p>
        <div className="mt-10">
          <ShortenIllustration />
        </div>
      </div>

      <ul className="grid gap-3 text-sm max-md:hidden lg:grid-cols-2">
        {FEATURES.map(({ icon: Icon, text }) => (
          <li key={text} className="text-sidebar-muted flex items-start gap-3">
            <span className="bg-sidebar-active text-chart-on-dark grid size-8 shrink-0 place-items-center rounded-lg">
              <Icon size={16} aria-hidden />
            </span>
            <span className="pt-1.5 text-pretty">{t(text)}</span>
          </li>
        ))}
      </ul>
    </header>
  )
}

function ThemeButton() {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" onClick={toggle} className="btn-icon max-md:text-sidebar-muted max-md:hover:bg-sidebar-active max-md:hover:text-sidebar-ink"
      aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'}>
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  )
}

function AuthForm({ mode, email, onForgot }: { mode: Mode; email: { current: string }; onForgot: () => void }) {
  const t = useT()
  const isNew = mode === 'register'
  const queryClient = useQueryClient()
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const { register, handleSubmit, formState, watch } = useForm<AuthValues>({
    resolver: zodResolver(isNew ? registerSchema : loginSchema),
    defaultValues: { name: '', email: email.current, password: '' },
  })
  const { errors } = formState
  const password = watch('password')

  useEffect(() => {
    const subscription = watch((values) => {
      email.current = values.email ?? ''
    })
    return () => subscription.unsubscribe()
  }, [watch, email])

  const mutation = useMutation({
    mutationFn: ({ name, email, password }: AuthValues) =>
      isNew ? createAccount({ name, email, password }) : login({ email, password }),
    networkMode: 'always',
    onSuccess: (user) => setUser(queryClient, user),
  })

  const field = (name: keyof AuthValues) => ({
    id: name,
    className: 'field pl-10',
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': `${name}-note`,
    ...register(name),
  })

  const checkCaps = (event: KeyboardEvent<HTMLInputElement>) => setCapsLock(event.getModifierState?.('CapsLock') ?? false)

  return (
    <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="mt-6 space-y-5">
      {isNew && (
        <Field id="name" label={t('Nome')} hint="" error={errors.name?.message}>
          <WithIcon icon={UserRound}>
            <input {...field('name')} type="text" autoComplete="name" placeholder={t('Como podemos te chamar?')} />
          </WithIcon>
        </Field>
      )}
      <Field id="email" label={t('E-mail')} hint="" error={errors.email?.message}>
        <WithIcon icon={Mail}>
          <input
            {...field('email')}
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="voce@exemplo.com"
          />
        </WithIcon>
      </Field>
      <Field id="password" label={t('Senha')} hint={isNew ? t('Pelo menos 8 caracteres.') : ''} error={errors.password?.message}>
        <WithIcon icon={LockKeyhole}>
          <input
            {...field('password')}
            type={showPassword ? 'text' : 'password'}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            placeholder={t(isNew ? 'Crie uma senha' : 'Sua senha')}
            onKeyDown={checkCaps}
            onKeyUp={checkCaps}
            onBlur={(event) => {
              setCapsLock(false)
              return register('password').onBlur(event)
            }}
            className="field px-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
            aria-pressed={showPassword}
            className="text-muted hover:text-ink absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md transition-colors"
          >
            {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </WithIcon>
        {capsLock && (
          <p className="text-warning flex items-center gap-1.5 text-sm">
            <ArrowBigUp size={16} aria-hidden /> {t('Caps Lock está ativado.')}
          </p>
        )}
        {isNew && <Strength password={password} />}
        {!isNew && (
          <button type="button" onClick={onForgot} className="text-accent text-sm font-medium hover:underline">
            {t('Esqueci a senha')}
          </button>
        )}
      </Field>

      <FormError error={mutation.error} />
      <SubmitButton pending={mutation.isPending}>{t(TEXT[mode].submit)}</SubmitButton>
    </form>
  )
}

export function WithIcon({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="relative">
      <Icon size={18} aria-hidden className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
      {children}
    </div>
  )
}

const LEVELS = [
  { label: 'Muito curta', color: 'bg-danger' },
  { label: 'Fraca', color: 'bg-danger' },
  { label: 'Razoável', color: 'bg-warning' },
  { label: 'Boa', color: 'bg-success' },
  { label: 'Forte', color: 'bg-success' },
]

/** Uma estimativa simples: tamanho e variedade de caracteres. */
export function passwordScore(password: string) {
  if (password.length < 8) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length
  const score = 1 + (kinds >= 2 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (password.length >= 12 ? 1 : 0)
  return Math.min(score, 4)
}

export function Strength({ password }: { password: string }) {
  if (!password) return null
  const score = passwordScore(password)
  const level = LEVELS[score]!
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1.5 flex-1 rounded-full transition-colors ${step <= Math.max(score, 1) ? level.color : 'bg-line'}`}
          />
        ))}
      </div>
      <span className="text-muted min-w-28 text-right text-xs whitespace-nowrap">Força: {level.label.toLowerCase()}</span>
    </div>
  )
}
