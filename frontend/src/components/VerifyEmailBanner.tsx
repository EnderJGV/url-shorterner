import { useMutation } from '@tanstack/react-query'
import { MailWarning } from 'lucide-react'
import { resendVerification } from '../api/auth'
import { useT } from '../i18n'

/** Aviso no topo do painel enquanto o e-mail não foi confirmado. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const t = useT()
  const resend = useMutation({ mutationFn: resendVerification })

  return (
    <div role="status" className="bg-warning-soft text-ink mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-4 py-3 text-sm">
      <MailWarning size={18} aria-hidden className="text-warning shrink-0" />
      <p className="min-w-0 flex-1 text-pretty">
        {t('Confirme seu e-mail: enviamos um link para')} <strong className="font-medium">{email}</strong>.
      </p>
      {resend.isSuccess ? (
        <span className="text-muted">{t('Link enviado. Confira sua caixa de entrada.')}</span>
      ) : (
        <button
          type="button"
          onClick={() => resend.mutate()}
          disabled={resend.isPending}
          className="text-accent font-medium hover:underline disabled:opacity-60"
        >
          {resend.isPending ? t('Aguarde…') : t('Reenviar link')}
        </button>
      )}
      {resend.error && <span className="text-danger w-full">{resend.error.message}</span>}
    </div>
  )
}
