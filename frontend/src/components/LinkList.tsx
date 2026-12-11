import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { ApiError, getLink, type LinkDetails } from '../api/links'
import { displayUrl, shortUrl } from '../config'
import type { SavedLink } from '../hooks/useSavedLinks'
import { CopyButton } from './CopyButton'
import { QrButton } from './QrButton'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })

function clicksText({ clicks, max_clicks }: LinkDetails) {
  if (max_clicks !== null) return `${clicks} de ${max_clicks} cliques`
  return clicks === 1 ? '1 clique' : `${clicks} cliques`
}

function expiryText({ expires_at, status }: LinkDetails) {
  if (!expires_at) return null
  const date = new Date(expires_at)
  const past = date.getTime() <= Date.now()
  // Já esgotou os cliques: a data futura não importa mais
  if (status === 'expired' && !past) return null
  return `${past ? 'Expirou' : 'Expira'} em ${dateFormat.format(date)}`
}

function Status({ query }: { query: UseQueryResult<LinkDetails> }) {
  let text = 'Carregando…'
  let style = 'text-muted'

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    text = missing ? 'Não existe mais' : 'Sem conexão'
  } else if (query.data?.status === 'active') {
    text = 'Ativo'
    style = 'bg-accent-soft text-accent'
  } else if (query.data) {
    text = 'Expirado'
    style = 'bg-danger-soft text-danger'
  }
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${style}`}>{text}</span>
}

interface Props {
  links: SavedLink[]
  onRemove: (code: string) => void
}

export function LinkList({ links, onRemove }: Props) {
  const queries = useQueries({
    queries: links.map(({ code }) => ({
      queryKey: ['link', code],
      queryFn: ({ signal }: { signal: AbortSignal }) => getLink(code, signal),
    })),
  })

  return (
    <section aria-labelledby="saved-title" className="mt-14">
      <h2 id="saved-title" className="text-xl font-semibold tracking-tight">
        Seus links
      </h2>
      <p className="text-muted mt-1 text-sm">Esta lista fica salva só neste navegador.</p>

      {links.length === 0 ? (
        <p className="border-line text-muted mt-5 rounded-xl border border-dashed px-4 py-10 text-center text-sm">
          Os links que você criar aparecem aqui, com o total de cliques.
        </p>
      ) : (
        <ul className="border-line divide-line mt-5 divide-y border-y">
          {links.map((link, index) => {
            const query = queries[index]!
            const url = shortUrl(link.code)
            const expiry = query.data && expiryText(query.data)
            return (
              <li key={link.code} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:gap-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono font-medium break-all underline-offset-4 hover:underline"
                    >
                      /{link.code}
                    </a>
                    <Status query={query} />
                  </div>
                  <p className="text-muted mt-1 truncate text-sm" title={link.original_url}>
                    {displayUrl(link.original_url)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-5">
                  <div className="text-sm tabular-nums sm:text-right">
                    {query.data && <p>{clicksText(query.data)}</p>}
                    {expiry && <p className="text-muted">{expiry}</p>}
                  </div>
                  <div className="flex">
                    <CopyButton text={url} iconOnly />
                    <QrButton code={link.code} iconOnly />
                    <button
                      type="button"
                      onClick={() => onRemove(link.code)}
                      title="Remover da lista (o link continua funcionando)"
                      aria-label={`Remover ${link.code} da lista (o link continua funcionando)`}
                      className="btn-icon"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
