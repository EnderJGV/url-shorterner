import { useT } from '../i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronsUpDown, Plus, Settings } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createWorkspace, deleteWorkspace, getWorkspaces, renameWorkspace, type Workspace } from '../api/workspaces'
import { routes } from '../hooks/useHashRoute'
import { switchWorkspace, WORKSPACES_KEY } from '../queryClient'
import { useWorkspaceId } from '../workspace'
import { Dialog } from './Dialog'
import { toast } from './Toaster'

export const ROLE_LABELS = { owner: 'Dono', editor: 'Editor', viewer: 'Leitor' } as const

export const useWorkspaces = () =>
  useQuery({ queryKey: WORKSPACES_KEY, queryFn: ({ signal }) => getWorkspaces(signal) })

/** O espaço atual: o escolhido ou, sem escolha, o primeiro da conta. */
export function useCurrentWorkspace(): Workspace | undefined {
  const { data } = useWorkspaces()
  const selected = useWorkspaceId()
  return data?.find(({ id }) => String(id) === selected) ?? data?.[0]
}

const ITEM = 'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/10'

/** Leitores só veem: os botões de criar, editar e excluir somem. */
export function useCanEdit() {
  return useCurrentWorkspace()?.role !== 'viewer'
}

/** Menu para trocar de espaço, criar um novo e abrir as configurações do atual. */
export function WorkspaceSwitcher() {
  const t = useT()
  const queryClient = useQueryClient()
  const workspaces = useWorkspaces()
  const selected = useWorkspaceId()
  const current = useCurrentWorkspace()
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'create' | 'settings' | null>(null)
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)

  // O espaço guardado não existe mais: volta ao primeiro
  useEffect(() => {
    if (workspaces.data && selected && !workspaces.data.some(({ id }) => String(id) === selected)) {
      switchWorkspace(queryClient, null)
    }
  }, [workspaces.data, selected, queryClient])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  if (!current) return null

  const choose = (workspace: Workspace) => {
    setOpen(false)
    if (workspace.id === current.id) return
    switchWorkspace(queryClient, workspace.id)
    window.location.hash = routes.dashboard
  }

  return (
    <div ref={root} className="relative max-md:order-3 max-md:w-full max-md:pt-3 md:mt-6">
      <button
        type="button"
        onClick={() => setOpen((shown) => !shown)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="bg-sidebar-active/60 hover:bg-sidebar-active flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors"
      >
        <span className="bg-chart-on-dark/20 text-chart-on-dark grid size-8 shrink-0 place-items-center rounded-md text-sm font-semibold uppercase">
          {current.name[0]}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="text-sidebar-muted block text-[0.7rem] font-semibold tracking-wider uppercase">{t('Espaço')}</span>
          <span className="block truncate text-sm font-medium">{current.name}</span>
        </span>
        <ChevronsUpDown size={16} aria-hidden className="text-sidebar-muted shrink-0" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Espaços"
          className="bg-sidebar border-sidebar-line absolute inset-x-0 top-full z-30 mt-1.5 rounded-lg border p-1.5 shadow-xl"
        >
          {workspaces.data!.map((workspace) => (
            <button
              key={workspace.id}
              type="button"
              role="menuitemradio"
              aria-checked={workspace.id === current.id}
              onClick={() => choose(workspace)}
              className={ITEM}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{workspace.name}</span>
                <span className="text-sidebar-muted block text-xs">
                  {t(ROLE_LABELS[workspace.role])} · {workspace.links} {workspace.links === 1 ? 'link' : 'links'}
                </span>
              </span>
              {workspace.id === current.id && <Check size={16} aria-hidden className="text-chart-on-dark shrink-0" />}
            </button>
          ))}
          <div className="bg-sidebar-line my-1.5 h-px" />
          <button type="button" role="menuitem" onClick={() => (setOpen(false), setDialog('create'))} className={ITEM}>
            <Plus size={16} aria-hidden /> {t('Novo espaço')}
          </button>
          {current.role === 'owner' && (
            <button type="button" role="menuitem" onClick={() => (setOpen(false), setDialog('settings'))} className={ITEM}>
              <Settings size={16} aria-hidden /> {t('Configurações do espaço')}
            </button>
          )}
        </div>
      )}

      {dialog === 'create' && <CreateWorkspaceDialog onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <WorkspaceSettingsDialog workspace={current} onClose={() => setDialog(null)} />}
    </div>
  )
}

function NameForm({ initial, submit, pending, error, label }: {
  initial: string
  submit: (name: string) => void
  pending: boolean
  error: Error | null
  label: string
}) {
  const [name, setName] = useState(initial)
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) submit(name.trim())
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Nome do espaço</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          autoFocus
          placeholder="Ex.: Loja, Campanhas, Pessoal"
          className="field"
        />
      </label>
      {error && <p role="alert" className="text-danger text-sm">{error.message}</p>}
      <button type="submit" disabled={pending || !name.trim()} className="btn-primary h-10 w-full">
        {pending ? 'Salvando…' : label}
      </button>
    </form>
  )
}

function CreateWorkspaceDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: createWorkspace,
    onSuccess: (workspace) => {
      switchWorkspace(queryClient, workspace.id)
      window.location.hash = routes.dashboard
      toast(`Espaço "${workspace.name}" criado.`)
      onClose()
    },
  })
  return (
    <Dialog title="Novo espaço" onClose={onClose}>
      <p className="text-muted mb-4 text-sm text-pretty">
        Cada espaço tem os próprios links e acessos. Use para separar projetos, clientes ou equipes.
      </p>
      <NameForm initial="" submit={(name) => create.mutate(name)} pending={create.isPending} error={create.error} label="Criar espaço" />
    </Dialog>
  )
}

function WorkspaceSettingsDialog({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const rename = useMutation({
    mutationFn: (name: string) => renameWorkspace(workspace.id, name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_KEY })
      toast('Nome do espaço salvo.')
      onClose()
    },
  })
  const remove = useMutation({
    mutationFn: () => deleteWorkspace(workspace.id),
    onSuccess: () => {
      switchWorkspace(queryClient, null)
      window.location.hash = routes.dashboard
      toast(`Espaço "${workspace.name}" excluído.`)
      onClose()
    },
  })

  return (
    <Dialog title="Configurações do espaço" onClose={onClose}>
      <NameForm initial={workspace.name} submit={(name) => rename.mutate(name)} pending={rename.isPending} error={rename.error} label="Salvar nome" />
      <div className="border-line mt-6 border-t pt-5">
        <h3 className="text-sm font-medium">Excluir espaço</h3>
        <p className="text-muted mt-1 text-sm text-pretty">
          Apaga os {workspace.links} {workspace.links === 1 ? 'link' : 'links'} deste espaço e todos os acessos. Não dá para desfazer.
        </p>
        {remove.error && <p role="alert" className="text-danger mt-2 text-sm">{remove.error.message}</p>}
        {confirming ? (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="btn-quiet bg-danger-soft text-danger hover:border-danger flex-1 disabled:opacity-60">
              {remove.isPending ? 'Excluindo…' : 'Sim, excluir tudo'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="btn-quiet flex-1">
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="btn-quiet text-danger mt-3 w-full">
            Excluir espaço
          </button>
        )}
      </div>
    </Dialog>
  )
}
