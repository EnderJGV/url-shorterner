import { useQuery } from '@tanstack/react-query'
import { Link2, Plus, SearchX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listLinks, type Link, type LinkDetails } from '../api/links'
import { EmptyState } from '../components/EmptyState'
import { LinkForm } from '../components/LinkForm'
import { LinkList } from '../components/LinkList'
import { LinkResult } from '../components/LinkResult'
import { QueryView } from '../components/QueryView'
import { Segmented } from '../components/Segmented'
import { routes } from '../hooks/useHashRoute'
import { useRefreshLinks } from '../hooks/useRefreshLinks'

type Filter = 'all' | LinkDetails['status']

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'paused', label: 'Pausados' },
  { value: 'expired', label: 'Expirados' },
]

type Sort = 'recent' | 'clicks'

export function LinksPage({ creating }: { creating: boolean }) {
  const refresh = useRefreshLinks()
  const links = useQuery({ queryKey: ['links'], queryFn: ({ signal }) => listLinks(signal) })
  const [created, setCreated] = useState<Link | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('recent')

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
    (filter === 'all' || link.status === filter) &&
    (link.code.toLowerCase().includes(term) || link.original_url.toLowerCase().includes(term))

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Links</h1>
          <p className="text-muted mt-1 text-sm">Todos os links da sua conta.</p>
        </div>
        {creating ? (
          <a href={routes.links} className="btn-quiet">
            <X size={16} aria-hidden />
            Fechar
          </a>
        ) : (
          // No computador, o menu já tem este botão
          <a href={routes.newLink} className="btn-primary h-10 text-sm md:hidden">
            <Plus size={16} aria-hidden />
            Novo link
          </a>
        )}
      </div>

      {creating && (
        <div className="mb-8">
          <LinkForm onCreated={onCreated} />
          {created && <LinkResult link={created} />}
        </div>
      )}

      <QueryView query={links}>
        {(all) => {
          if (all.length === 0) {
            return (
              <EmptyState
                icon={Link2}
                title="Nenhum link cadastrado"
                action={
                  !creating && (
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
            <>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Buscar links"
                  placeholder="Buscar por código ou URL"
                  className="field sm:max-w-xs"
                />
                <Segmented label="Status" options={FILTERS} value={filter} onChange={setFilter} />
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as Sort)}
                  aria-label="Ordenar"
                  className="field w-auto lg:ml-auto"
                >
                  <option value="recent">Mais recentes</option>
                  <option value="clicks">Mais acessados</option>
                </select>
              </div>
              {visible.length > 0 ? (
                <LinkList links={visible} />
              ) : (
                <EmptyState icon={SearchX} title="Nenhum link encontrado">
                  Mude a busca ou o filtro de status.
                </EmptyState>
              )}
            </>
          )
        }}
      </QueryView>
    </>
  )
}
