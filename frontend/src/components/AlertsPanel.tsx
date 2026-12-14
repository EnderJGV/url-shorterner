import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createAlert, deleteAlert, listAlerts, type Alert } from '../api/links'
import { formatDateTime, formatNumber } from '../format'
import { Panel } from './Panel'
import { QueryView } from './QueryView'
import { useCanEdit } from './WorkspaceSwitcher'

function describe(alert: Alert) {
  const what =
    alert.kind === 'clicks_over'
      ? `Ao passar de ${formatNumber(alert.threshold)} acessos`
      : `${formatNumber(alert.threshold)} ${alert.threshold === 1 ? 'hora' : 'horas'} antes de expirar`
  return `${what}, por ${alert.channel === 'email' ? 'e-mail' : 'webhook'}`
}

/** Avisos do link: cada um dispara uma vez. */
export function AlertsPanel({ code }: { code: string }) {
  const queryClient = useQueryClient()
  const canEdit = useCanEdit()
  const key = ['alerts', code]
  const alerts = useQuery({ queryKey: key, queryFn: ({ signal }) => listAlerts(code, signal) })
  const [kind, setKind] = useState<Alert['kind']>('clicks_over')
  const [threshold, setThreshold] = useState('100')
  const [channel, setChannel] = useState<Alert['channel']>('email')
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const create = useMutation({ mutationFn: () => createAlert(code, { kind, threshold: Number(threshold), channel }), onSuccess: refresh })
  const remove = useMutation({ mutationFn: deleteAlert, onSettled: refresh })
  const valid = /^\d+$/.test(threshold) && Number(threshold) >= 1

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (valid) create.mutate()
  }

  return (
    <Panel title="Alertas" icon={BellRing}>
      <QueryView query={alerts}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-muted text-sm">Nenhum alerta. Receba um aviso quando o link fizer sucesso ou estiver perto de expirar.</p>
          ) : (
            <ul className="divide-line divide-y text-sm">
              {list.map((alert) => (
                <li key={alert.id} className="flex items-center gap-3 py-2.5">
                  <p className="min-w-0 flex-1">
                    {describe(alert)}
                    <span className="text-muted block text-xs">
                      {alert.fired_at ? `Disparou em ${formatDateTime(alert.fired_at)}` : 'Aguardando'}
                    </span>
                  </p>
                  {canEdit && (
                    <button type="button" onClick={() => remove.mutate(alert.id)} aria-label={`Excluir alerta: ${describe(alert)}`} className="btn-icon">
                      <Trash2 size={16} aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      {canEdit && (
        <form onSubmit={submit} className="border-line mt-4 flex flex-wrap items-end gap-2 border-t pt-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Avisar</span>
            <select value={kind} onChange={(event) => setKind(event.target.value as Alert['kind'])} className="field h-10 w-auto text-sm">
              <option value="clicks_over">ao passar de N acessos</option>
              <option value="expiring_soon">N horas antes de expirar</option>
            </select>
          </label>
          <label className="w-24 flex flex-col gap-1.5">
            <span className="text-sm font-medium">N</span>
            <input value={threshold} onChange={(event) => setThreshold(event.target.value)} inputMode="numeric" className="field h-10 text-sm" aria-invalid={!valid} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Por</span>
            <select value={channel} onChange={(event) => setChannel(event.target.value as Alert['channel'])} className="field h-10 w-auto text-sm">
              <option value="email">E-mail</option>
              <option value="webhook">Webhook</option>
            </select>
          </label>
          <button type="submit" disabled={!valid || create.isPending} className="btn-primary h-10 text-sm">Criar alerta</button>
          {create.error && <p role="alert" className="text-danger w-full text-sm">{create.error.message}</p>}
        </form>
      )}
    </Panel>
  )
}
