import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Clock, Globe } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { addDomain, getDomains, removeDomain, verifyDomain, type Workspace } from '../api/workspaces'
import { CopyButton } from './CopyButton'
import { Panel } from './Panel'
import { QueryView } from './QueryView'
import { toast } from './Toaster'

/** Domínios próprios: cadastrar, ver o registro TXT, verificar e remover. */
export function DomainsPanel({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient()
  const key = ['domains', workspace.id]
  const domains = useQuery({ queryKey: key, queryFn: ({ signal }) => getDomains(workspace.id, signal) })
  const [hostname, setHostname] = useState('')
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const add = useMutation({
    mutationFn: () => addDomain(workspace.id, hostname.trim()),
    onSuccess: () => {
      setHostname('')
      void refresh()
    },
  })
  const verify = useMutation({
    mutationFn: (id: number) => verifyDomain(workspace.id, id),
    onSuccess: (domain) => toast(`${domain.hostname} verificado. Já pode ser usado nos links.`),
    onError: (error) => toast(error.message),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: number) => removeDomain(workspace.id, id),
    onSuccess: () => toast('Domínio removido. Os links continuam no domínio padrão.'),
    onSettled: refresh,
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (hostname.trim()) add.mutate()
  }

  return (
    <Panel title="Domínios próprios" icon={Globe}>
      <p className="text-muted -mt-2 mb-4 text-sm text-pretty">
        Use um domínio seu nos links, como <span className="font-mono">go.suaempresa.com</span>. Aponte o domínio para este
        servidor (registro A ou CNAME) e crie o registro TXT mostrado abaixo. O HTTPS é emitido sozinho depois da verificação.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1 flex flex-col gap-1.5">
          <span className="text-sm font-medium">Domínio</span>
          <input
            value={hostname}
            onChange={(event) => setHostname(event.target.value)}
            placeholder="go.suaempresa.com"
            autoCapitalize="none"
            spellCheck={false}
            className="field font-mono"
          />
        </label>
        <button type="submit" disabled={add.isPending || !hostname.trim()} className="btn-primary h-11">
          {add.isPending ? 'Adicionando…' : 'Adicionar domínio'}
        </button>
      </form>
      {add.error && <p role="alert" className="text-danger mt-2 text-sm">{add.error.message}</p>}

      <QueryView query={domains}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-muted mt-5 text-sm">Nenhum domínio próprio.</p>
          ) : (
            <ul className="divide-line mt-5 divide-y">
              {list.map((domain) => (
                <li key={domain.id} className="space-y-3 py-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="min-w-0 flex-1 truncate font-mono font-medium">{domain.hostname}</p>
                    {domain.verified ? (
                      <span className="bg-success-soft text-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                        <CircleCheck size={14} aria-hidden /> Verificado
                      </span>
                    ) : (
                      <>
                        <span className="bg-warning-soft text-warning inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                          <Clock size={14} aria-hidden /> Aguardando DNS
                        </span>
                        <button type="button" onClick={() => verify.mutate(domain.id)} disabled={verify.isPending} className="btn-quiet">
                          Verificar agora
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => remove.mutate(domain.id)} disabled={remove.isPending} className="btn-quiet text-danger">
                      Remover
                    </button>
                  </div>
                  {!domain.verified && (
                    <dl className="bg-bg grid gap-2 rounded-lg p-3 text-sm sm:grid-cols-[auto_1fr_auto] sm:items-center">
                      <dt className="text-muted">Tipo</dt>
                      <dd className="font-mono sm:col-span-2">TXT</dd>
                      <dt className="text-muted">Nome</dt>
                      <dd className="min-w-0 font-mono break-all">{domain.txt_name}</dd>
                      <CopyButton text={domain.txt_name} iconOnly />
                      <dt className="text-muted">Valor</dt>
                      <dd className="min-w-0 font-mono break-all">{domain.txt_value}</dd>
                      <CopyButton text={domain.txt_value} iconOnly />
                    </dl>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </Panel>
  )
}
