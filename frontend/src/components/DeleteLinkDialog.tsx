import { useMutation } from '@tanstack/react-query'
import { deleteLink, type LinkDetails } from '../api/links'
import { useRefreshLinks } from '../hooks/useRefreshLinks'
import { Dialog } from './Dialog'
import { toast } from './Toaster'

interface Props {
  link: LinkDetails
  onClose: () => void
  onDeleted?: () => void
}

export function DeleteLinkDialog({ link, onClose, onDeleted }: Props) {
  const refresh = useRefreshLinks()
  const mutation = useMutation({
    mutationFn: () => deleteLink(link.code),
    networkMode: 'always',
    onSuccess: () => {
      onClose()
      onDeleted?.()
      refresh()
      toast(`/${link.code} foi excluído`)
    },
  })

  return (
    <Dialog title={`Excluir /${link.code}?`} onClose={onClose}>
      <p className="text-muted text-sm">
        O link para de funcionar e o histórico de acessos dele ({link.clicks}) é apagado. Não dá para desfazer. Se quiser
        só interromper os acessos, pause o link.
      </p>
      {mutation.error && (
        <p role="alert" className="bg-danger-soft text-danger mt-4 rounded-md px-3 py-2.5 text-sm">
          {mutation.error.message}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-quiet">
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="btn-quiet bg-danger-soft text-danger hover:border-danger disabled:opacity-60"
        >
          {mutation.isPending ? 'Excluindo…' : 'Excluir link'}
        </button>
      </div>
    </Dialog>
  )
}
