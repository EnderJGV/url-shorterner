import { Lock } from 'lucide-react'
import { ApiKeysPanel } from '../components/ApiKeysPanel'
import { DomainsPanel } from '../components/DomainsPanel'
import { EmptyState } from '../components/EmptyState'
import { WebhooksPanel } from '../components/WebhooksPanel'
import { useCurrentWorkspace } from '../components/WorkspaceSwitcher'

export function IntegrationsPage() {
  const workspace = useCurrentWorkspace()
  if (!workspace) return null
  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Integrações</h1>
        <p className="text-muted mt-1 text-sm">Conecte {workspace.name} a outros sistemas.</p>
      </div>
      {workspace.role === 'owner' ? (
        <div className="space-y-6">
          <ApiKeysPanel workspace={workspace} />
          <WebhooksPanel workspace={workspace} />
          <DomainsPanel workspace={workspace} />
        </div>
      ) : (
        <EmptyState icon={Lock} title="Só quem é dono do espaço">
          Peça a quem é dono para criar chaves de API e webhooks.
        </EmptyState>
      )}
    </div>
  )
}
