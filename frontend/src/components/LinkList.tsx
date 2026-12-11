import { ChartColumn, ExternalLink } from 'lucide-react'
import type { LinkDetails } from '../api/links'
import { displayUrl, shortUrl } from '../config'
import { formatDateTime } from '../format'
import { routes } from '../hooks/useHashRoute'
import { CopyButton } from './CopyButton'
import { LinkStatus } from './LinkStatus'
import { QrButton } from './QrButton'

function clicksText({ clicks, max_clicks }: LinkDetails) {
  if (max_clicks !== null) return `${clicks} de ${max_clicks} cliques`
  return clicks === 1 ? '1 clique' : `${clicks} cliques`
}

function expiryText({ expires_at, status }: LinkDetails) {
  if (!expires_at) return null
  const past = new Date(expires_at).getTime() <= Date.now()
  // Já esgotou os cliques: a data futura não importa mais
  if (status === 'expired' && !past) return null
  return `${past ? 'Expirou' : 'Expira'} em ${formatDateTime(expires_at)}`
}

export function LinkList({ links }: { links: LinkDetails[] }) {
  return (
    <ul className="border-line bg-surface divide-line divide-y rounded-xl border">
      {links.map((link) => {
        const url = shortUrl(link.code)
        const expiry = expiryText(link)
        return (
          <li key={link.code} className="flex flex-col gap-2 p-4 sm:px-5 lg:flex-row lg:items-center lg:gap-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <a
                  href={routes.link(link.code)}
                  className="font-mono font-medium break-all underline-offset-4 hover:underline"
                >
                  /{link.code}
                </a>
                <LinkStatus status={link.status} />
              </div>
              <p className="text-muted mt-1 truncate text-sm" title={link.original_url}>
                {displayUrl(link.original_url)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
              <div className="text-sm tabular-nums lg:text-right">
                <p>{clicksText(link)}</p>
                {expiry && <p className="text-muted">{expiry}</p>}
              </div>
              <div className="flex">
                <a
                  href={routes.link(link.code)}
                  title="Ver acessos"
                  aria-label={`Ver acessos de ${link.code}`}
                  className="btn-icon"
                >
                  <ChartColumn size={16} aria-hidden />
                </a>
                <CopyButton text={url} iconOnly />
                <QrButton code={link.code} iconOnly />
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir (conta como acesso)"
                  aria-label={`Abrir ${link.code} (conta como acesso)`}
                  className="btn-icon"
                >
                  <ExternalLink size={16} aria-hidden />
                </a>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
