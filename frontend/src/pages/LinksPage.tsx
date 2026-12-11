import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { listLinks, type Link, type LinkDetails } from '../api/links'
import { LinkForm } from '../components/LinkForm'
import { LinkList } from '../components/LinkList'
import { LinkResult } from '../components/LinkResult'
import { Segmented } from '../components/Segmented'
import { QueryView } from '../components/StatsView'

type Filter = 'all' | LinkDetails['status']

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'expired', label: 'Expirados' },
]

export function LinksPage() {
  const queryClient = useQueryClient()
  const links = useQuery({ queryKey: ['links'], queryFn: ({ signal }) => listLinks(signal) })
  const [formOpen, setFormOpen] = useState(false)
  const [created, setCreated] = useState<Link | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const onCreated = (link: Link) => {
    setCreated(link)
    void queryClient.invalidateQueries({ queryKey: ['links'] })
    void queryClient.invalidateQueries({ queryKey: ['overview'] })
  }

  const toggleForm = () => {
    setFormOpen(!formOpen)
    setCreated(null)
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
          <p className="text-muted mt-1 text-sm">Todos os links cadastrados.</p>
        </div>
        <button
          type="button"
          onClick={toggleForm}
          aria-expanded={formOpen}
          className={formOpen ? 'btn-quiet' : 'btn-primary h-10 text-sm'}
        >
          {formOpen ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
          {formOpen ? 'Fechar' : 'Novo link'}
        </button>
      </div>

      {formOpen && (
        <div className="mb-8">
          <LinkForm onCreated={onCreated} />
          {created && <LinkResult link={created} />}
        </div>
      )}

      <QueryView query={links}>
        {(all) => {
          if (all.length === 0) {
            return (
              <p className="border-line text-muted rounded-xl border border-dashed px-4 py-14 text-center text-sm">
                Nenhum link cadastrado. Crie o primeiro em “Novo link”.
              </p>
            )
          }
          const visible = all.filter(matches)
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
              </div>
              {visible.length > 0 ? (
                <LinkList links={visible} />
              ) : (
                <p className="text-muted py-14 text-center text-sm">Nenhum link encontrado com esses filtros.</p>
              )}
            </>
          )
        }}
      </QueryView>
    </>
  )
}
