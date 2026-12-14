import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, FileUp, Link2, ListFilter, Plus, Search, SearchX, Tag, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listLinks, listTrash, type Link, type LinkDetails } from '../api/links'
import { BatchBar } from '../components/BatchBar'
import { BulkImportDialog } from '../components/BulkImportDialog'
import { EmptyState } from '../components/EmptyState'
import { LinkForm } from '../components/LinkForm'
import { LinkList } from '../components/LinkList'
import { LinkResult } from '../components/LinkResult'
import { QueryView } from '../components/QueryView'
import { StatusFilter, type StatusFilterValue } from '../components/StatusFilter'
import { useCanEdit } from '../components/WorkspaceSwitcher'
import { routes } from '../hooks/useHashRoute'
import { useT } from '../i18n'
import { useRefreshLinks } from '../hooks/useRefreshLinks'

type Sort = 'recent' | 'clicks'

const tagNames = (links: LinkDetails[]) => [...new Set(links.flatMap((link) => link.tags))].sort()

export function LinksPage({ creating: requested }: { creating: boolean }) {
  const t = useT()
  const canEdit = useCanEdit()
  const creating = requested && canEdit
  const refresh = useRefreshLinks()
  const links = useQuery({
    queryKey: ['links'],
    queryFn: ({ signal }) => listLinks(signal),
  })
  const [created, setCreated] = useState<Link | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<StatusFilterValue>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [tag, setTag] = useState('')
  const [trash, setTrash] = useState(false)
  const [importing, setImporting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const trashed = useQuery({ queryKey: ['links', 'trash'], queryFn: ({ signal }) => listTrash(signal), enabled: trash })
  const toggle = (code: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  const showTrash = (value: boolean) => {
    setTrash(value)
    setSelected(new Set())
  }

  // Ao fechar o formulário, o último link criado sai da tela
  useEffect(() => {
    if (!creating) setCreated(null)
  }, [creating])

  const onCreated = (link: Link) => {
    setCreated(link)
    refresh()
  }

  const term = search.trim().toLowerCase()
  const matches = (link: LinkDetails) =>
    (trash || filter === 'all' || link.status === filter) &&
    (!tag || link.tags.includes(tag)) &&
    (link.code.toLowerCase().includes(term) ||
      link.original_url.toLowerCase().includes(term) ||
      link.tags.some((name) => name.toLowerCase().includes(term)))

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t(trash ? 'Lixeira' : 'Links')}</h1>
          <p className="text-muted mt-1 text-sm">
            {trash
              ? 'Links excluídos ficam aqui por 30 dias. Restaure ou exclua de vez.'
              : t('Crie, organize e acompanhe todos os links da sua conta.')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {trash ? (
            <button type="button" onClick={() => showTrash(false)} className="btn-quiet">
              <ArrowLeft size={16} aria-hidden /> {t('Voltar aos links')}
            </button>
          ) : (
            <>
              {canEdit && (
                <button type="button" onClick={() => setImporting(true)} className="btn-quiet">
                  <FileUp size={16} aria-hidden /> {t('Importar CSV')}
                </button>
              )}
              <button type="button" onClick={() => showTrash(true)} className="btn-quiet">
                <Trash2 size={16} aria-hidden /> {t('Lixeira')}
              </button>
            </>
          )}
        {creating ? (
          <a href={routes.links} className="btn-quiet">
            <X size={16} aria-hidden />
            Fechar
          </a>
        ) : (
          // No computador, o menu já tem este botão
          canEdit && <a href={routes.newLink} className="btn-primary h-10 text-sm md:hidden">
            <Plus size={16} aria-hidden />
            Novo link
          </a>
        )}
        </div>
      </div>
      {importing && <BulkImportDialog onClose={() => setImporting(false)} />}

      {creating && !trash && (
        <div className="mb-8">
          <LinkForm onCreated={onCreated} />
          {created && <LinkResult link={created} />}
        </div>
      )}

      <QueryView query={trash ? trashed : links}>
        {(all) => {
          if (all.length === 0 && trash) {
            return (
              <EmptyState icon={Trash2} title="A lixeira está vazia">
                Os links excluídos aparecem aqui por 30 dias.
              </EmptyState>
            )
          }
          if (all.length === 0) {
            return (
              <EmptyState
                icon={Link2}
                title="Nenhum link cadastrado"
                action={
                  !creating && canEdit && (
                    <a href={routes.newLink} className="btn-primary h-10 text-sm">
                      Criar o primeiro
                    </a>
                  )
                }
              >
                Encurte uma URL para começar a acompanhar os acessos.
              </EmptyState>
            )
          }
          const visible = all.filter(matches)
          // A API já manda do mais novo para o mais antigo
          if (sort === 'clicks') visible.sort((a, b) => b.clicks - a.clicks)
          return (
            <section aria-label="Lista de links" className="card @container overflow-hidden">
              {/* Filtros no topo do quadro: tudo o que está nesta faixa muda a lista logo abaixo */}
              <div className="border-line flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-3 pb-3 sm:px-5 @5xl:pb-0">
                {trash ? <div className="h-12" /> : <StatusFilter links={all} value={filter} onChange={setFilter} />}
                <div className="flex w-full flex-wrap items-center gap-3 @5xl:ml-auto @5xl:w-auto @5xl:py-2.5">
                  <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 @5xl:w-80 @5xl:flex-none">
                    <Search
                      size={16}
                      className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      aria-label={t('Buscar links')}
                      placeholder={t('Buscar por código ou URL')}
                      className="field h-10 pl-9 text-sm"
                    />
                  </div>
                  {tagNames(all).length > 0 && (
                    <label className="border-line bg-surface focus-within:outline-accent text-muted relative flex h-10 w-full items-center sm:w-auto rounded-md border focus-within:outline-2 focus-within:outline-offset-2">
                      <Tag size={16} className="pointer-events-none absolute left-3" aria-hidden />
                      <span className="sr-only">Filtrar por tag</span>
                      <select
                        value={tag}
                        onChange={(event) => setTag(event.target.value)}
                        className="text-ink h-full w-full cursor-pointer appearance-none rounded-md bg-transparent pr-9 pl-9 text-sm font-medium outline-none"
                      >
                        <option value="">{t('Todas as tags')}</option>
                        {tagNames(all).map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                      <ChevronDown size={16} className="pointer-events-none absolute right-3" aria-hidden />
                    </label>
                  )}
                  <label className="border-line bg-surface focus-within:outline-accent text-muted relative flex h-10 w-full items-center sm:w-auto rounded-md border focus-within:outline-2 focus-within:outline-offset-2">
                    <ListFilter size={16} className="pointer-events-none absolute left-3" aria-hidden />
                    <span className="sr-only">Ordenar</span>
                    <select
                      value={sort}
                      onChange={(event) => setSort(event.target.value as Sort)}
                      className="text-ink h-full w-full cursor-pointer appearance-none rounded-md bg-transparent pr-9 pl-9 text-sm font-medium outline-none"
                    >
                      <option value="recent">{t('Mais recentes')}</option>
                      <option value="clicks">{t('Mais acessados')}</option>
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3" aria-hidden />
                  </label>
                </div>
              </div>
              {canEdit && selected.size > 0 && (
                <BatchBar codes={[...selected]} trash={trash} onDone={() => setSelected(new Set())} />
              )}
              {visible.length > 0 ? (
                <LinkList links={visible} trash={trash} selected={selected} onToggle={canEdit ? toggle : undefined} />
              ) : (
                <div className="flex flex-col items-center px-6 py-14 text-center">
                  <SearchX size={22} className="text-muted" aria-hidden />
                  <p className="mt-3 font-semibold">{t('Nenhum link encontrado')}</p>
                  <p className="text-muted mt-1 text-sm">{t('Mude a busca ou escolha outro status.')}</p>
                </div>
              )}
            </section>
          )
        }}
      </QueryView>
    </div>
  )
}
