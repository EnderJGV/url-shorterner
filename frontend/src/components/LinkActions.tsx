import { useMutation } from '@tanstack/react-query'
import { Pause, Pencil, Play, Trash2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { updateLink, type LinkDetails } from '../api/links'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { DeleteLinkDialog } from './DeleteLinkDialog'
import { EditLinkDialog } from './EditLinkDialog'
import { toast } from './Toaster'
import { useCanEdit } from './WorkspaceSwitcher'

interface Props {
  link: LinkDetails
  iconOnly?: boolean
  onDeleted?: () => void
}

/** Editar, pausar ou reativar e excluir. */
export function LinkActions({ link, iconOnly = false, onDeleted }: Props) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  const refresh = useRefreshLinks()
  const canEdit = useCanEdit()
  const toggle = useMutation({
    mutationFn: () => updateLink(link.code, { is_active: !link.is_active }),
    networkMode: 'always',
    onSuccess: ({ code, is_active }) => toast(`/${code} foi ${is_active ? 'reativado' : 'pausado'}`),
    onSettled: refresh,
  })

  if (!canEdit) return null

  const action = (label: string, Icon: LucideIcon, onClick: () => void, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? `${label} ${link.code}` : undefined}
      className={iconOnly ? 'btn-icon' : 'btn-quiet max-sm:flex-1'}
    >
      <Icon size={16} aria-hidden />
      {!iconOnly && label}
    </button>
  )

  const toggleLabel = toggle.isError ? 'Falhou, tentar de novo' : link.is_active ? 'Pausar' : 'Reativar'

  return (
    <>
      {action('Editar', Pencil, () => setOpen('edit'))}
      {action(toggleLabel, link.is_active ? Pause : Play, () => toggle.mutate(), toggle.isPending)}
      {action('Excluir', Trash2, () => setOpen('delete'))}
      {toggle.isError && (
        <span role="alert" className="sr-only">
          {toggle.error.message}
        </span>
      )}
      {open === 'edit' && <EditLinkDialog link={link} onClose={() => setOpen(null)} />}
      {open === 'delete' && <DeleteLinkDialog link={link} onClose={() => setOpen(null)} onDeleted={onDeleted} />}
    </>
  )
}
