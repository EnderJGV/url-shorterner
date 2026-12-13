/** Convite aberto sem login: volta para ele depois de entrar ou criar a conta. */
const KEY = 'pending-invite'

export function savePendingInvite(token: string) {
  try {
    sessionStorage.setItem(KEY, token)
  } catch {
    // Sem armazenamento: a pessoa abre o link do e-mail de novo
  }
}

export function takePendingInvite(): string | null {
  try {
    const token = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return token
  } catch {
    return null
  }
}
