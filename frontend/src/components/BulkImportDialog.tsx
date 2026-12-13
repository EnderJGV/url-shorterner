import { useMutation } from '@tanstack/react-query'
import { FileUp } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { bulkCreate, type BulkResult, type CreateLinkPayload } from '../api/links'
import { parseCsv } from '../csv'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { normalizeUrl, splitTags } from '../schemas/link'
import { Dialog } from './Dialog'

const COLUMNS: Record<string, keyof CreateLinkPayload> = {
  url: 'original_url',
  original_url: 'original_url',
  destino: 'original_url',
  alias: 'custom_alias',
  custom_alias: 'custom_alias',
  final: 'custom_alias',
  expires_at: 'expires_at',
  expira: 'expires_at',
  max_clicks: 'max_clicks',
  limite: 'max_clicks',
  tags: 'tags',
}
const MAX_ROWS = 500

/** Transforma as linhas do CSV no corpo de /api/links/bulk. A API valida cada uma. */
export function rowsToLinks(rows: string[][]): CreateLinkPayload[] {
  const [header = [], ...body] = rows
  const fields = header.map((name) => COLUMNS[name.trim().toLowerCase()])
  return body.map((cells) => {
    const link: Record<string, unknown> = {}
    fields.forEach((field, index) => {
      const value = cells[index]?.trim()
      if (!field || !value) return
      if (field === 'original_url') link.original_url = normalizeUrl(value)
      else if (field === 'max_clicks') link.max_clicks = Number(value)
      else if (field === 'tags') link.tags = splitTags(value.replaceAll(';', ',').replaceAll('|', ','))
      else if (field === 'expires_at') {
        const date = new Date(value.includes('T') || value.includes(' ') ? value.replace(' ', 'T') : `${value}T23:59`)
        link.expires_at = Number.isNaN(date.getTime()) ? value : date.toISOString()
      } else link[field] = value
    })
    return link as unknown as CreateLinkPayload
  })
}

export function BulkImportDialog({ onClose }: { onClose: () => void }) {
  const refresh = useRefreshLinks()
  const [links, setLinks] = useState<CreateLinkPayload[] | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const create = useMutation({ mutationFn: bulkCreate, onSuccess: refresh })

  const read = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    create.reset()
    if (!file) return
    const parsed = rowsToLinks(parseCsv(await file.text()))
    if (!parsed.length || !parsed.some((link) => link.original_url)) {
      setLinks(null)
      setFileError('Não achei a coluna "url". Confira o cabeçalho do arquivo.')
      return
    }
    setFileError(parsed.length > MAX_ROWS ? `Use até ${MAX_ROWS} linhas por arquivo.` : null)
    setLinks(parsed)
  }

  const results = create.data
  const created = results?.filter((result) => result.code).length ?? 0
  const failed: BulkResult[] = results?.filter((result) => result.error) ?? []

  return (
    <Dialog title="Importar links de um CSV" onClose={onClose}>
      <p className="text-muted text-sm text-pretty">
        A primeira linha precisa ter os nomes das colunas: <code className="font-mono">url</code> (obrigatória),{' '}
        <code className="font-mono">alias</code>, <code className="font-mono">expires_at</code>,{' '}
        <code className="font-mono">max_clicks</code> e <code className="font-mono">tags</code> (separadas por ponto e vírgula).
      </p>
      <label className="border-line hover:border-control mt-4 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm">
        <FileUp size={22} aria-hidden className="text-accent" />
        <span className="font-medium">Escolher arquivo .csv</span>
        <input type="file" accept=".csv,text/csv" onChange={read} className="sr-only" />
      </label>
      {fileError && <p role="alert" className="text-danger mt-3 text-sm">{fileError}</p>}

      {links && !fileError && !results && (
        <div className="mt-4">
          <p className="text-sm">{links.length} {links.length === 1 ? 'link encontrado' : 'links encontrados'}. Primeiros:</p>
          <ul className="text-muted mt-2 space-y-1 font-mono text-xs">
            {links.slice(0, 5).map((link, index) => (
              <li key={index} className="truncate">{link.custom_alias ? `/${link.custom_alias} → ` : ''}{link.original_url}</li>
            ))}
          </ul>
          {create.error && <p role="alert" className="text-danger mt-3 text-sm">{create.error.message}</p>}
          <button type="button" onClick={() => create.mutate(links)} disabled={create.isPending} className="btn-primary mt-4 h-10 w-full">
            {create.isPending ? 'Importando…' : `Criar ${links.length} ${links.length === 1 ? 'link' : 'links'}`}
          </button>
        </div>
      )}

      {results && (
        <div role="status" className="mt-4 space-y-2 text-sm">
          <p className="font-medium">{created} {created === 1 ? 'link criado' : 'links criados'}.</p>
          {failed.length > 0 && (
            <>
              <p className="text-danger">{failed.length} com erro:</p>
              <ul className="text-muted max-h-48 space-y-1 overflow-y-auto text-xs">
                {failed.map((result) => (
                  <li key={result.index}>Linha {result.index + 2}: {result.error}</li>
                ))}
              </ul>
            </>
          )}
          <button type="button" onClick={onClose} className="btn-quiet mt-2 w-full">Fechar</button>
        </div>
      )}
    </Dialog>
  )
}
