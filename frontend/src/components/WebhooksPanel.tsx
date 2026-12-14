import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Send, TriangleAlert, Webhook as WebhookIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  createWebhook,
  deleteWebhook,
  getDeliveries,
  getWebhooks,
  testWebhook,
  updateWebhook,
  WEBHOOK_EVENTS,
  type Webhook,
  type WebhookEvent,
  type Workspace,
} from '../api/workspaces'
import { formatDateTime } from '../format'
import { CopyButton } from './CopyButton'
import { Panel } from './Panel'
import { QueryView } from './QueryView'
import { toast } from './Toaster'

const EVENT_LABELS: Record<WebhookEvent, string> = {
  'link.created': 'Link criado',
  'link.updated': 'Link editado ou pausado',
  'link.deleted': 'Link excluído',
  'click.created': 'Cada acesso',
}
const STATUS_LABELS = { pending: 'Na fila', delivered: 'Entregue', failed: 'Falhou' }
const STATUS_STYLES = { pending: 'bg-warning-soft text-warning', delivered: 'bg-success-soft text-success', failed: 'bg-danger-soft text-danger' }

export function WebhooksPanel({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient()
  const key = ['webhooks', workspace.id]
  const hooks = useQuery({ queryKey: key, queryFn: ({ signal }) => getWebhooks(workspace.id, signal) })
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<WebhookEvent[]>(['link.created', 'click.created'])
  const [secret, setSecret] = useState<string | null>(null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const create = useMutation({
    mutationFn: () => createWebhook(workspace.id, url.trim(), events),
    onSuccess: (hook) => {
      setSecret(hook.secret)
      setUrl('')
      void refresh()
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (url.trim() && events.length) create.mutate()
  }
  const toggleEvent = (event: WebhookEvent) =>
    setEvents((chosen) => (chosen.includes(event) ? chosen.filter((item) => item !== event) : [...chosen, event]))

  return (
    <Panel title="Webhooks" icon={WebhookIcon}>
      <p className="text-muted -mt-2 mb-4 text-sm text-pretty">
        Receba um POST com JSON a cada evento escolhido. Confira a origem pelo cabeçalho{' '}
        <code className="bg-bg rounded px-1 font-mono text-xs">X-Signature</code>, um HMAC-SHA256 do corpo com o segredo.
      </p>

      {secret && (
        <div role="status" className="bg-warning-soft mb-4 rounded-lg p-4 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlert size={16} aria-hidden className="text-warning" /> Copie o segredo agora: ele não aparece de novo.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="bg-surface border-line min-w-0 flex-1 break-all rounded-md border px-3 py-2 font-mono text-xs">{secret}</code>
            <CopyButton text={secret} />
          </div>
        </div>
      )}

      <form onSubmit={submit} className="space-y-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Endereço que recebe</span>
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://seu-sistema.com/webhooks/links"
            className="field"
            aria-invalid={Boolean(create.error)}
          />
        </label>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1.5 text-sm font-medium">Eventos</legend>
          {WEBHOOK_EVENTS.map((event) => (
            <label key={event} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={events.includes(event)} onChange={() => toggleEvent(event)} className="accent-accent size-4" />
              {EVENT_LABELS[event]}
            </label>
          ))}
        </fieldset>
        {create.error && <p role="alert" className="text-danger text-sm">{create.error.message}</p>}
        <button type="submit" disabled={create.isPending || !url.trim() || !events.length} className="btn-primary h-10">
          {create.isPending ? 'Criando…' : 'Adicionar webhook'}
        </button>
      </form>

      <QueryView query={hooks}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-muted mt-5 text-sm">Nenhum webhook.</p>
          ) : (
            <ul className="divide-line mt-5 divide-y">
              {list.map((hook) => (
                <WebhookRow key={hook.id} hook={hook} workspace={workspace} onChange={refresh} />
              ))}
            </ul>
          )
        }
      </QueryView>
    </Panel>
  )
}

function WebhookRow({ hook, workspace, onChange }: { hook: Webhook; workspace: Workspace; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const deliveriesKey = ['deliveries', hook.id]
  const deliveries = useQuery({
    queryKey: deliveriesKey,
    queryFn: ({ signal }) => getDeliveries(workspace.id, hook.id, signal),
    enabled: open,
  })
  const test = useMutation({
    mutationFn: () => testWebhook(workspace.id, hook.id),
    onSuccess: (delivery) =>
      toast(delivery.status === 'delivered' ? 'Teste entregue.' : `O teste falhou: ${delivery.last_error ?? 'sem resposta'}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: deliveriesKey }),
  })
  const toggle = useMutation({ mutationFn: () => updateWebhook(workspace.id, hook.id, { active: !hook.active }), onSettled: onChange })
  const remove = useMutation({ mutationFn: () => deleteWebhook(workspace.id, hook.id), onSuccess: () => toast('Webhook excluído.'), onSettled: onChange })

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-sm">{hook.url}</p>
          <p className="text-muted text-sm">
            {hook.events.map((event) => EVENT_LABELS[event]).join(', ')}
            {!hook.active && <span className="text-danger"> · desativado{hook.failures ? ' depois de falhas seguidas' : ''}</span>}
          </p>
        </div>
        <button type="button" onClick={() => test.mutate()} disabled={test.isPending} className="btn-quiet">
          <Send size={14} aria-hidden /> Testar
        </button>
        <button type="button" onClick={() => toggle.mutate()} disabled={toggle.isPending} className="btn-quiet">
          {hook.active ? 'Desativar' : 'Reativar'}
        </button>
        <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="btn-quiet text-danger">
          Excluir
        </button>
        <button type="button" onClick={() => setOpen((shown) => !shown)} aria-expanded={open} className="btn-icon" aria-label="Últimas entregas">
          <ChevronDown size={16} aria-hidden className={open ? 'rotate-180' : ''} />
        </button>
      </div>
      {open && (
        <div className="mt-3">
          <QueryView query={deliveries}>
            {(list) =>
              list.length === 0 ? (
                <p className="text-muted text-sm">Nenhuma entrega ainda.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {list.map((delivery) => (
                    <li key={delivery.id} className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[delivery.status]}`}>
                        {STATUS_LABELS[delivery.status]}
                      </span>
                      <span className="font-mono text-xs">{delivery.event}</span>
                      <span className="text-muted text-xs">
                        {formatDateTime(delivery.created_at)} · {delivery.attempts} {delivery.attempts === 1 ? 'tentativa' : 'tentativas'}
                        {delivery.last_error && ` · ${delivery.last_error}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryView>
        </div>
      )}
    </li>
  )
}
