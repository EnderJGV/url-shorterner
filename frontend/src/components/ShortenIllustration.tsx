import { ArrowDown, MousePointerClick } from 'lucide-react'

const BARS = [30, 45, 38, 60, 52, 78, 100]

/** Uma URL longa vira um link curto, que passa a ser medido. */
export function ShortenIllustration() {
  return (
    <div aria-hidden className="max-w-md font-mono text-sm">
      <p className="border-sidebar-active text-sidebar-muted rounded-lg border border-dashed px-4 py-3 break-all">
        https://exemplo.com/loja/campanhas/2026/natal/ofertas?categoria=presentes&amp;pagina=1
      </p>
      <ArrowDown size={20} className="text-sidebar-muted my-3 ml-4" />
      <div className="bg-sidebar-active/80 rounded-lg p-4 shadow-2xl ring-1 shadow-black/30 ring-white/10 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <p className="text-lg font-medium">seu.link/natal</p>
          <span className="text-chart-on-dark flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-sans font-medium">
            <MousePointerClick size={14} />
            1.284 acessos
          </span>
        </div>
        <div className="mt-4 flex h-16 items-end gap-1.5">
          {BARS.map((height, index) => (
            <span
              key={height}
              className="bg-chart-on-dark animate-grow flex-1 origin-bottom rounded-t-sm"
              style={{ height: `${height}%`, animationDelay: `${index * 60}ms`, opacity: 0.55 + index * 0.075 }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
