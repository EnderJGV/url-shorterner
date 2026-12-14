import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createApiKey, getApiKeys, revokeApiKey, type Role, type Workspace } from '../api/workspaces'
import { formatDateTime } from '../format'
import { CopyButton } from './CopyButton'
import { Panel } from './Panel'
import { QueryView } from './QueryView'
import { toast } from './Toaster'
import { ROLE_LABELS } from './WorkspaceSwitcher'

/** Criar, listar e revogar chaves de API do espaço. Só quem é dono. */
export function ApiKeysPanel({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient()
  const key = ['api-keys', workspace.id]
  const keys = useQuery({ queryKey: key, queryFn: ({ signal }) => getApiKeys(workspace.id, signal) })
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('editor')
  const [created, setCreated] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: () => createApiKey(workspace.id, name.trim(), role),
    onSuccess: (apiKey) => {
      setCreated(apiKey.token)
      setName('')
      void queryClient.invalidateQueries({ queryKey: key })
    },
  })
  const revoke = useMutation({
    mutationFn: (keyId: number) => revokeApiKey(workspace.id, keyId),
    onSuccess: () => toast('Chave revogada. Quem a usava perde o acesso na hora.'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) create.mutate()
  }

  return (
    <Panel title="Chaves de API" icon={KeyRound}>
      <p className="text-muted -mt-2 mb-4 text-sm text-pretty">
        Use uma chave para criar e consultar links por scripts, pela CLI ou pela extensão, com o cabeçalho{' '}
        <code className="bg-bg rounded px-1 font-mono text-xs">Authorization: Bearer &lt;chave&gt;</code>.
      </p>

      {created && (
        <div role="status" className="bg-warning-soft mb-4 rounded-lg p-4 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlert size={16} aria-hidden className="text-warning" /> Copie a chave agora: ela não aparece de novo.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="bg-surface border-line min-w-0 flex-1 break-all rounded-md border px-3 py-2 font-mono text-xs">{created}</code>
            <CopyButton text={created} />
          </div>
        </div>
      )}

      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 flex flex-col gap-1.5">
          <span className="text-sm font-medium">Nome da chave</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Ex.: Planilha de campanhas" className="field" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Permissão</span>
          <select value={role} onChange={(event) => setRole(event.target.value as Role)} className="field w-auto">
            <option value="editor">Criar e editar links</option>
            <option value="viewer">Só ler</option>
          </select>
        </label>
        <button type="submit" disabled={create.isPending || !name.trim()} className="btn-primary h-11">
          {create.isPending ? 'Criando…' : 'Criar chave'}
        </button>
      </form>
      {create.error && <p role="alert" className="text-danger mt-2 text-sm">{create.error.message}</p>}

      <QueryView query={keys}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-muted mt-5 text-sm">Nenhuma chave ativa.</p>
          ) : (
            <ul className="divide-line mt-5 divide-y">
              {list.map((apiKey) => (
                <li key={apiKey.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{apiKey.name}</p>
                    <p className="text-muted text-sm">
                      <code className="font-mono">{apiKey.prefix}_…</code> · {ROLE_LABELS[apiKey.role]} ·{' '}
                      {apiKey.last_used_at ? `usada em ${formatDateTime(apiKey.last_used_at)}` : 'nunca usada'}
                    </p>
                  </div>
                  <button type="button" onClick={() => revoke.mutate(apiKey.id)} disabled={revoke.isPending} className="btn-quiet text-danger">
                    Revogar
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </Panel>
  )
}
