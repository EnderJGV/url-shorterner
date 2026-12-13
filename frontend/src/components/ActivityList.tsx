import { useInfiniteQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { getAudit, type AuditItem } from '../api/links'
import { routes } from '../hooks/useHashRoute'
import { formatDateTime } from '../format'
import { EmptyState } from './EmptyState'
import { ROLE_LABELS } from './WorkspaceSwitcher'

const FIELD_LABELS: Record<string, string> = {
  original_url: 'destino',
  expires_at: 'expiração',
  max_clicks: 'limite de acessos',
  is_active: 'status',
  tags: 'tags',
  password: 'senha',
  starts_at: 'início',
  fallback_url: 'página alternativa',
  domain: 'domínio',
}

const role = (value: unknown) => ROLE_LABELS[value as keyof typeof ROLE_LABELS]?.toLowerCase() ?? String(value)

/** Frase da atividade, sem quem fez: "pausou /promo". */
export function describe({ action, link_code, data }: AuditItem): string {
  const link = `/${link_code}`
  switch (action) {
    case 'link.created':
      return `criou ${link}`
    case 'link.paused':
      return `pausou ${link}`
    case 'link.resumed':
      return `reativou ${link}`
    case 'link.deleted':
      return `mandou ${link} para a lixeira`
    case 'link.restored':
      return `restaurou ${link} da lixeira`
    case 'link.purged':
      return `excluiu ${link} de vez`
    case 'link.updated': {
      const fields = Object.keys(data).map((field) => FIELD_LABELS[field] ?? field)
      return `mudou ${fields.join(', ')} de ${link}`
    }
    case 'member.invited':
      return `convidou ${data.email} como ${role(data.role)}`
    case 'member.joined':
      return `entrou no espaço como ${role(data.role)}`
    case 'member.role_changed':
      return `tornou ${data.name} ${role(data.role)}`
    case 'member.removed':
      return `removeu ${data.name} do espaço`
    case 'member.left':
      return 'saiu do espaço'
    case 'api_key.created':
      return `criou a chave de API "${data.name}"`
    case 'api_key.revoked':
      return `revogou a chave de API "${data.name}"`
    case 'webhook.created':
      return `adicionou o webhook ${data.url}`
    case 'webhook.deleted':
      return `excluiu o webhook ${data.url}`
    case 'domain.added':
      return `adicionou o domínio ${data.hostname}`
    case 'domain.verified':
      return `verificou o domínio ${data.hostname}`
    case 'domain.removed':
      return `removeu o domínio ${data.hostname}`
    case 'workspace.renamed':
      return `renomeou o espaço para "${data.name}"`
    default:
      return action
  }
}

/** Atividade do espaço ou de um link, com "Ver mais" para as mais antigas. */
export function ActivityList({ code, limit = 30 }: { code?: string; limit?: number }) {
  const query = useInfiniteQuery({
    queryKey: ['audit', code ?? null],
    queryFn: ({ pageParam, signal }) => getAudit({ code, before: pageParam ?? undefined, limit }, signal),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next_before,
  })

  if (query.isPending) return <p className="text-muted py-4 text-sm">Carregando…</p>
  if (query.isError) return <p role="alert" className="text-danger py-4 text-sm">{query.error.message}</p>
  const items = query.data.pages.flatMap((page) => page.items)
  if (items.length === 0) {
    return <EmptyState icon={History} title="Nenhuma atividade ainda">As mudanças nos links e na equipe aparecem aqui.</EmptyState>
  }

  return (
    <div>
      <ol className="divide-line divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm">
            <p className="min-w-0 text-pretty">
              <strong className="font-medium">{item.user_name ?? 'Conta excluída'}</strong>{' '}
              {!code && item.link_code && !['link.deleted', 'link.purged'].includes(item.action) ? (
                <a href={routes.link(item.link_code)} className="hover:text-accent hover:underline">
                  {describe(item)}
                </a>
              ) : (
                describe(item)
              )}
            </p>
            <time dateTime={item.created_at} className="text-muted shrink-0 text-xs">
              {formatDateTime(item.created_at)}
            </time>
          </li>
        ))}
      </ol>
      {query.hasNextPage && (
        <button type="button" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage} className="btn-quiet mt-3">
          {query.isFetchingNextPage ? 'Carregando…' : 'Ver mais'}
        </button>
      )}
    </div>
  )
}
