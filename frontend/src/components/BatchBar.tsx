import { useMutation } from '@tanstack/react-query'
import { ChartLine, Pause, Play, RotateCcw, Tag, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { batchLinks, type BatchActionName } from '../api/links'
import { routes } from '../hooks/useHashRoute'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { toast } from './Toaster'

const DONE: Record<BatchActionName, string> = {
  pause: 'pausados',
  resume: 'reativados',
  delete: 'enviados para a lixeira',
  restore: 'restaurados',
  purge: 'excluídos de vez',
  add_tag: 'marcados com a tag',
  remove_tag: 'sem a tag',
}

/** Ações para os links marcados na lista. */
export function BatchBar({ codes, trash, onDone }: { codes: string[]; trash: boolean; onDone: () => void }) {
  const refresh = useRefreshLinks()
  const [tagging, setTagging] = useState(false)
  const [tag, setTag] = useState('')
  const [confirmPurge, setConfirmPurge] = useState(false)
  const run = useMutation({
    mutationFn: ({ action, tag }: { action: BatchActionName; tag?: string }) => batchLinks(codes, action, tag),
    onSuccess: ({ updated }, { action }) => {
      toast(`${updated} ${updated === 1 ? 'link' : 'links'} ${DONE[action]}.`)
      setTagging(false)
      setTag('')
      onDone()
    },
    onError: (error) => toast(error.message),
    onSettled: refresh,
  })
  const addTag = (event: FormEvent) => {
    event.preventDefault()
    if (tag.trim()) run.mutate({ action: 'add_tag', tag: tag.trim() })
  }
  const button = (label: string, Icon: typeof Pause, action: () => void, danger = false) => (
    <button type="button" onClick={action} disabled={run.isPending} className={`btn-quiet ${danger ? 'text-danger' : ''}`}>
      <Icon size={15} aria-hidden /> {label}
    </button>
  )

  return (
    <div role="region" aria-label="Ações nos links marcados" className="bg-accent-soft flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-5">
      <p className="mr-2 text-sm font-medium">
        {codes.length} {codes.length === 1 ? 'marcado' : 'marcados'}
      </p>
      {trash ? (
        <>
          {button('Restaurar', RotateCcw, () => run.mutate({ action: 'restore' }))}
          {confirmPurge
            ? button('Confirmar: excluir de vez', Trash2, () => run.mutate({ action: 'purge' }), true)
            : button('Excluir de vez', Trash2, () => setConfirmPurge(true), true)}
        </>
      ) : tagging ? (
        <form onSubmit={addTag} className="flex items-center gap-2">
          <input value={tag} onChange={(event) => setTag(event.target.value)} maxLength={40} autoFocus aria-label="Tag" placeholder="Nome da tag" className="field h-10 w-40 text-sm" />
          <button type="submit" disabled={run.isPending || !tag.trim()} className="btn-primary h-10 text-sm">Adicionar</button>
          <button type="button" onClick={() => setTagging(false)} className="btn-quiet">Cancelar</button>
        </form>
      ) : (
        <>
          {button('Pausar', Pause, () => run.mutate({ action: 'pause' }))}
          {button('Reativar', Play, () => run.mutate({ action: 'resume' }))}
          {button('Adicionar tag', Tag, () => setTagging(true))}
          {codes.length >= 2 && codes.length <= 5 && button('Comparar', ChartLine, () => {
            window.location.hash = routes.compare(codes)
          })}
          {button('Excluir', Trash2, () => run.mutate({ action: 'delete' }), true)}
        </>
      )}
      <button type="button" onClick={onDone} aria-label="Desmarcar todos" className="btn-icon ml-auto">
        <X size={16} aria-hidden />
      </button>
    </div>
  )
}
