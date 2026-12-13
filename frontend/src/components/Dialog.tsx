import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

/** Janela já aberta: quem usa decide quando montar. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="border-line bg-surface text-ink m-auto max-h-[calc(100dvh-2rem)] w-160 max-w-[calc(100vw-2rem)] overflow-y-auto animate-rise rounded-xl border p-5 shadow-xl backdrop:bg-black/60 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id={titleId} className="min-w-0 font-semibold break-words">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="btn-icon">
          <X size={18} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  )
}
