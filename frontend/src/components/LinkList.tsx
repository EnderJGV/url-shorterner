import { ChevronRight } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { LinkDetails } from '../api/links'
import { displayUrl, shortUrl } from '../config'
import { formatDate, formatDateTime, formatNumber } from '../format'
import { routes } from '../hooks/useHashRoute'
import { CopyButton } from './CopyButton'
import { LinkActions } from './LinkActions'
import { LinkStatus } from './LinkStatus'
import { QrButton } from './QrButton'

// Link | Cliques | Datas | Ações. Cada linha é uma grade própria: as larguras precisam ser as mesmas do
// cabeçalho, por isso as ações têm largura fixa
const COLUMNS = 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(9rem,1fr)_minmax(10rem,1fr)_14rem] lg:items-center lg:gap-6'

function expiryText({ expires_at, status }: LinkDetails) {
  if (!expires_at) return null
  const past = new Date(expires_at).getTime() <= Date.now()
  // Já esgotou os cliques: a data futura não importa mais
  if (status === 'expired' && !past) return null
  return `${past ? 'Expirou' : 'Expira'} em ${formatDateTime(expires_at)}`
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function Clicks({ link }: { link: LinkDetails }) {
  const { clicks, max_clicks } = link
  return (
    <div className="tabular-nums lg:text-center">
      <p className="text-sm">
        <span className="font-semibold">{formatNumber(clicks)}</span>
        <span className="text-muted">
          {max_clicks === null ? (clicks === 1 ? ' clique' : ' cliques') : ` de ${formatNumber(max_clicks)}`}
        </span>
      </p>
      {max_clicks !== null && (
        <div className="bg-line mt-1.5 h-1.5 w-full max-w-40 rounded-full lg:mx-auto" aria-hidden>
          <div
            className="bg-chart h-full rounded-full"
            style={{ width: `${Math.min(clicks / max_clicks, 1) * 100}%` }}
          />
        </div>
      )}
    </div>
  )
}

/**
 * A linha inteira abre os dados do link. Pelo teclado, o caminho é o código, que é um link.
 * Botões, links e janelas dentro da linha seguem com a própria ação.
 */
function openLink(event: MouseEvent, code: string) {
  if ((event.target as Element).closest('a, button, input, select, dialog')) return
  window.location.hash = routes.link(code)
}

export function LinkList({ links }: { links: LinkDetails[] }) {
  return (
    <>
      <div
        className={`${COLUMNS} border-line bg-bg/70 text-muted hidden border-b px-5 py-3 text-xs font-medium tracking-wide uppercase`}
        aria-hidden
      >
        <span>Link</span>
        <span className="text-center">Cliques</span>
        <span className="text-center">Datas</span>
        <span className="sr-only">Ações</span>
      </div>
      <ul className="divide-line divide-y">
        {links.map((link) => {
          const url = shortUrl(link.code)
          const host = hostOf(link.original_url)
          const expiry = expiryText(link)
          return (
            <li
              key={link.code}
              onClick={(event) => openLink(event, link.code)}
              className={`${COLUMNS} hover:bg-bg/60 flex cursor-pointer flex-col gap-3 p-4 transition-colors sm:px-5`}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                {/* Inicial do site de destino: ajuda a achar o link de olho */}
                <span
                  className="bg-accent-soft text-accent flex size-10 shrink-0 items-center justify-center rounded-lg font-semibold uppercase"
                  aria-hidden
                >
                  {host[0]}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      href={routes.link(link.code)}
                      className="text-accent font-mono font-medium break-all underline-offset-4 hover:underline"
                    >
                      /{link.code}
                    </a>
                    <LinkStatus status={link.status} />
                  </div>
                  <p className="text-muted mt-0.5 truncate text-sm" title={link.original_url}>
                    {displayUrl(link.original_url)}
                  </p>
                </div>
              </div>

              <div className="flex items-end justify-between gap-4 pl-13.5 lg:contents">
                <Clicks link={link} />
                <div className="text-muted text-right text-xs lg:text-center">
                  <p>Criado em {formatDate(link.created_at)}</p>
                  {expiry && <p className="mt-0.5">{expiry}</p>}
                </div>
              </div>

              <div className="-ml-2 flex flex-wrap pl-13.5 lg:ml-0 lg:justify-end lg:pl-0">
                <CopyButton text={url} iconOnly />
                <QrButton code={link.code} iconOnly />
                <LinkActions link={link} iconOnly />
                <ChevronRight size={18} className="text-muted ml-1 self-center max-lg:hidden" aria-hidden />
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
