import { Download, QrCode, X } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { useRef, useState } from 'react'
import { displayUrl, shortUrl } from '../config'

interface Props {
  code: string
  domain?: string | null
  iconOnly?: boolean
}

export function QrButton({ code, domain, iconOnly = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [open, setOpen] = useState(false)
  const url = shortUrl(code, domain)

  const show = () => {
    setOpen(true)
    dialog.current?.showModal()
  }

  const download = () => {
    const link = document.createElement('a')
    link.href = canvas.current!.toDataURL('image/png')
    link.download = `qr-${code}.png`
    link.click()
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className={iconOnly ? 'btn-icon' : 'btn-quiet max-sm:flex-1'}
        title={iconOnly ? 'QR code' : undefined}
        aria-label={iconOnly ? `QR code de ${code}` : undefined}
      >
        <QrCode size={16} aria-hidden />
        {!iconOnly && 'QR code'}
      </button>

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        aria-label={`QR code de ${code}`}
        className="border-line bg-surface text-ink m-auto w-80 max-w-[calc(100vw-2rem)] rounded-xl border backdrop:bg-black/60"
      >
        {open && (
          <div className="flex flex-col items-center gap-4 p-5">
            <div className="flex w-full items-center justify-between">
              <h2 className="font-semibold">QR code</h2>
              <button type="button" onClick={() => dialog.current?.close()} aria-label="Fechar" className="btn-icon">
                <X size={18} />
              </button>
            </div>
            {/* Sempre preto no branco: é o que as câmeras leem melhor */}
            <QRCodeCanvas ref={canvas} value={url} size={512} marginSize={3} className="size-56! rounded-md" />
            <p className="max-w-full font-mono text-sm break-all">{displayUrl(url)}</p>
            <button type="button" onClick={download} className="btn-primary h-10 w-full text-sm">
              <Download size={16} aria-hidden />
              Baixar PNG
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}
