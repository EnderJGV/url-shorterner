import { useMutation } from '@tanstack/react-query'
import { ChevronRight, Lock, RotateCcw, Trash2 } from 'lucide-react'
import type { MouseEvent } from 'react'
import { purgeLink, restoreLink, type LinkDetails } from '../api/links'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { displayUrl, shortUrl } from '../config'
import { formatDate, formatDateTime, formatNumber } from '../format'
import { routes } from '../hooks/useHashRoute'
import { CopyButton } from './CopyButton'
import { LinkActions } from './LinkActions'
import { LinkStatus } from './LinkStatus'
import { QrButton } from './QrButton'
import { toast } from './Toaster'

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

interface Props {
  links: LinkDetails[]
  /** Com seleção: uma caixa em cada linha, para as ações em lote */
  selected?: Set<string>
  onToggle?: (code: string) => void
  /** Links da lixeira: restaurar ou excluir de vez, sem abrir os dados */
  trash?: boolean
}

function TrashActions({ link }: { link: LinkDetails }) {
  const refresh = useRefreshLinks()
  const restore = useMutation({ mutationFn: () => restoreLink(link.code), onSuccess: () => toast(`/${link.code} foi restaurado`), onSettled: refresh })
  const purge = useMutation({ mutationFn: () => purgeLink(link.code), onSuccess: () => toast(`/${link.code} foi excluído de vez`), onSettled: refresh })
  return (
    <>
      <button type="button" onClick={() => restore.mutate()} disabled={restore.isPending} title="Restaurar" aria-label={`Restaurar ${link.code}`} className="btn-icon">
        <RotateCcw size={16} aria-hidden />
      </button>
      <button type="button" onClick={() => purge.mutate()} disabled={purge.isPending} title="Excluir de vez" aria-label={`Excluir de vez ${link.code}`} className="btn-icon text-danger">
        <Trash2 size={16} aria-hidden />
      </button>
    </>
  )
}

export function LinkList({ links, selected, onToggle, trash = false }: Props) {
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
          const url = shortUrl(link.code, link.domain)
          const host = hostOf(link.original_url)
          const expiry = expiryText(link)
          return (
            <li
              key={link.code}
              onClick={(event) => !trash && openLink(event, link.code)}
              className={`${COLUMNS} hover:bg-bg/60 flex flex-col gap-3 p-4 transition-colors sm:px-5 ${trash ? '' : 'cursor-pointer'} ${selected?.has(link.code) ? 'bg-accent-soft/40' : ''}`}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                {onToggle && (
                  <input
                    type="checkbox"
                    checked={selected?.has(link.code) ?? false}
                    onChange={() => onToggle(link.code)}
                    aria-label={`Marcar ${link.code}`}
                    className="accent-accent size-4 shrink-0"
                  />
                )}
                {/* Inicial do site de destino: ajuda a achar o link de olho */}
                <span
                  className="bg-accent-soft text-accent flex size-10 shrink-0 items-center justify-center rounded-lg font-semibold uppercase"
                  aria-hidden
                >
                  {host[0]}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {trash ? (
                      <span className="font-mono font-medium break-all">/{link.code}</span>
                    ) : (
                      <a
                        href={routes.link(link.code)}
                        className="text-accent font-mono font-medium break-all underline-offset-4 hover:underline"
                      >
                        /{link.code}
                      </a>
                    )}
                    {!trash && <LinkStatus status={link.status} />}
                    {link.has_password && <Lock size={14} aria-label="Protegido por senha" className="text-muted" />}
                  </div>
                  <p className="text-muted mt-0.5 truncate text-sm" title={link.original_url}>
                    {link.domain && <span className="text-ink">{link.domain} · </span>}
                    {displayUrl(link.original_url)}
                  </p>
                  {link.tags.length > 0 && (
                    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Tags">
                      {link.tags.map((tag) => (
                        <li key={tag} className="bg-bg border-line rounded-full border px-2 py-0.5 text-xs">{tag}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex items-end justify-between gap-4 pl-13.5 lg:contents">
                <Clicks link={link} />
                <div className="text-muted text-right text-xs lg:text-center">
                  <p>{trash && link.deleted_at ? `Na lixeira desde ${formatDate(link.deleted_at)}` : `Criado em ${formatDate(link.created_at)}`}</p>
                  {!trash && expiry && <p className="mt-0.5">{expiry}</p>}
                </div>
              </div>

              <div className="-ml-2 flex flex-wrap pl-13.5 lg:ml-0 lg:justify-end lg:pl-0">
                {trash ? (
                  <TrashActions link={link} />
                ) : (
                  <>
                    <CopyButton text={url} iconOnly />
                    <QrButton code={link.code} domain={link.domain} iconOnly />
                    <LinkActions link={link} iconOnly />
                    <ChevronRight size={18} className="text-muted ml-1 self-center max-lg:hidden" aria-hidden />
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
