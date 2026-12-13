import { useEffect } from 'react'
import { updateAccount, type User } from './api/auth'
import { Sidebar } from './components/Sidebar'
import { QueryView } from './components/QueryView'
import { Toaster } from './components/Toaster'
import { VerifyEmailBanner } from './components/VerifyEmailBanner'
import { useUser } from './hooks/useAuth'
import { routes, useHashRoute, useTokenRoute } from './hooks/useHashRoute'
import { takePendingInvite } from './pendingInvite'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { EmailLinkPage } from './pages/EmailLinkPage'
import { LinkPage } from './pages/LinkPage'
import { LinksPage } from './pages/LinksPage'
import { TeamPage } from './pages/TeamPage'
import { ActivityPage } from './pages/ActivityPage'
import { IntegrationsPage } from './pages/IntegrationsPage'
import { ComparePage } from './pages/ComparePage'
import { useWorkspaceId } from './workspace'
import { useShortcuts } from './hooks/useShortcuts'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { useCanEdit } from './components/WorkspaceSwitcher'

export function App() {
  const user = useUser()
  const tokenRoute = useTokenRoute()

  if (tokenRoute) return <EmailLinkPage route={tokenRoute} />
  if (user.data) return <Admin user={user.data} />
  if (user.data === null) return <AuthPage />
  return (
    <main className="p-4">
      <QueryView query={user}>{() => null}</QueryView>
    </main>
  )
}

function Admin({ user }: { user: User }) {
  const route = useHashRoute()
  const code = route.page === 'link' ? route.code : null
  // Trocar de espaço monta as páginas de novo, com os dados do novo espaço
  const workspace = useWorkspaceId()
  const shortcuts = useShortcuts(useCanEdit())

  // O relatório semanal chega às 8h no fuso do navegador
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (timezone && user.timezone && timezone !== user.timezone) void updateAccount({ timezone }).catch(() => undefined)
  }, [user.timezone])

  // Entrou depois de abrir um convite: volta para ele
  useEffect(() => {
    const invite = takePendingInvite()
    if (invite) window.location.hash = routes.invite(invite)
  }, [])

  // Trocar o hash não muda a rolagem: a nova tela abriria no meio
  useEffect(() => {
    // Com chaves: navegadores novos devolvem uma Promise, que o React recusa
    window.scrollTo(0, 0)
  }, [route.page, code])

  return (
    <div className="md:flex">
      <Sidebar page={route.page} user={user} />
      <main key={workspace ?? ''} className="min-w-0 flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        <div className="mx-auto max-w-[100rem]">
          {!user.email_verified && <VerifyEmailBanner email={user.email} />}
          {route.page === 'dashboard' && <DashboardPage name={user.name} />}
          {route.page === 'links' && <LinksPage creating={route.creating} />}
          {code && <LinkPage key={code} code={code} />}
          {route.page === 'team' && <TeamPage user={user} />}
          {route.page === 'activity' && <ActivityPage />}
          {route.page === 'integrations' && <IntegrationsPage />}
          {route.page === 'compare' && <ComparePage codes={route.codes} />}
        </div>
      </main>
      <Toaster />
      {shortcuts.help && <ShortcutsDialog onClose={shortcuts.closeHelp} />}
    </div>
  )
}
