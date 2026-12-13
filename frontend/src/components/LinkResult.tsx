import { ExternalLink } from 'lucide-react'
import type { Link } from '../api/links'
import { displayUrl, shortUrl } from '../config'
import { CopyButton } from './CopyButton'
import { QrButton } from './QrButton'

export function LinkResult({ link }: { link: Link }) {
  const url = shortUrl(link.code, link.domain)
  const saved = link.original_url.length - url.length

  return (
    <section role="status" aria-label="Link criado" className="bg-accent-soft animate-rise mt-4 rounded-xl p-4 sm:p-6">
      <p className="text-muted truncate text-sm" title={link.original_url}>
        {displayUrl(link.original_url)}
      </p>
      <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xl font-medium break-all sm:text-2xl">{displayUrl(url)}</p>
          {saved > 0 && <p className="text-muted mt-1 text-sm">{saved} caracteres a menos</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <CopyButton key={url} text={url} />
          <QrButton code={link.code} domain={link.domain} />
          <a href={url} target="_blank" rel="noreferrer" className="btn-quiet max-sm:flex-1">
            <ExternalLink size={16} aria-hidden />
            Abrir
          </a>
        </div>
      </div>
    </section>
  )
}
