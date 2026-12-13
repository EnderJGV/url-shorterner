import { Download, ImagePlus, QrCode, TriangleAlert, X } from 'lucide-react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { useRef, useState, type ChangeEvent } from 'react'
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

  const svg = useRef<SVGSVGElement>(null)
  const [style, setStyle] = useState<QrStyle>(() => loadStyle(code))
  const update = (changes: Partial<QrStyle>) =>
    setStyle((current) => {
      const next = { ...current, ...changes }
      saveStyle(code, next)
      return next
    })
  const lowContrast = contrast(style.fg, style.bg) < 4

  const save = (href: string, extension: string) => {
    const link = document.createElement('a')
    link.href = href
    link.download = `qr-${code}.${extension}`
    link.click()
  }
  const download = () => save(canvas.current!.toDataURL('image/png'), 'png')
  const downloadSvg = () => {
    const markup = new XMLSerializer().serializeToString(svg.current!)
    save(URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' })), 'svg')
  }
  const pickLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => update({ logo: String(reader.result) })
    reader.readAsDataURL(file)
  }
  // Com logo, a correção de erros alta deixa o código legível mesmo com o centro coberto
  const qrProps = {
    value: url,
    marginSize: 3,
    fgColor: style.fg,
    bgColor: style.bg,
    level: style.logo ? ('H' as const) : ('M' as const),
    imageSettings: style.logo ? { src: style.logo, height: 0.22, width: 0.22, excavate: true } : undefined,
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
            <QRCodeCanvas
              ref={canvas}
              {...qrProps}
              size={1024}
              imageSettings={qrProps.imageSettings && { ...qrProps.imageSettings, height: 225, width: 225 }}
              className="size-56! rounded-md"
            />
            {/* O SVG fica escondido: só serve para o download */}
            <QRCodeSVG
              ref={svg}
              {...qrProps}
              size={256}
              imageSettings={qrProps.imageSettings && { ...qrProps.imageSettings, height: 56, width: 56 }}
              className="hidden"
            />
            <p className="max-w-full font-mono text-sm break-all">{displayUrl(url)}</p>
            <div className="grid w-full grid-cols-2 gap-3 text-sm">
              <label className="flex items-center justify-between gap-2">
                Cor
                <input type="color" value={style.fg} onChange={(event) => update({ fg: event.target.value })} className="h-8 w-12 cursor-pointer" />
              </label>
              <label className="flex items-center justify-between gap-2">
                Fundo
                <input type="color" value={style.bg} onChange={(event) => update({ bg: event.target.value })} className="h-8 w-12 cursor-pointer" />
              </label>
            </div>
            {lowContrast && (
              <p role="alert" className="text-warning flex items-start gap-1.5 text-xs">
                <TriangleAlert size={14} aria-hidden className="mt-px shrink-0" /> Pouco contraste: algumas câmeras podem não ler.
                Prefira uma cor escura sobre fundo claro.
              </p>
            )}
            <div className="flex w-full flex-wrap gap-2">
              <label className="btn-quiet flex-1 cursor-pointer">
                <ImagePlus size={16} aria-hidden /> {style.logo ? 'Trocar logo' : 'Logo no centro'}
                <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={pickLogo} className="sr-only" />
              </label>
              {(style.logo || style.fg !== DEFAULT_STYLE.fg || style.bg !== DEFAULT_STYLE.bg) && (
                <button type="button" onClick={() => update(DEFAULT_STYLE)} className="btn-quiet">Restaurar</button>
              )}
            </div>
            <div className="flex w-full gap-2">
              <button type="button" onClick={download} className="btn-primary h-10 flex-1 text-sm">
                <Download size={16} aria-hidden />
                PNG
              </button>
              <button type="button" onClick={downloadSvg} className="btn-quiet flex-1">
                <Download size={16} aria-hidden />
                SVG
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

interface QrStyle {
  fg: string
  bg: string
  logo: string | null
}

// Preto no branco: o padrão que as câmeras leem melhor
const DEFAULT_STYLE: QrStyle = { fg: '#000000', bg: '#ffffff', logo: null }
const styleKey = (code: string) => `qr-style:${code}`

function loadStyle(code: string): QrStyle {
  try {
    return { ...DEFAULT_STYLE, ...JSON.parse(localStorage.getItem(styleKey(code)) ?? '{}') }
  } catch {
    return DEFAULT_STYLE
  }
}

function saveStyle(code: string, style: QrStyle) {
  try {
    localStorage.setItem(styleKey(code), JSON.stringify(style))
  } catch {
    // Logo grande demais para o armazenamento: vale só nesta visita
  }
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** Contraste WCAG entre duas cores #rrggbb. */
export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}
