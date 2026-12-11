import { ArrowDown } from 'lucide-react'

const BARS = [30, 45, 38, 60, 52, 78, 100]

/** Uma URL longa vira um link curto, que passa a ser medido. */
export function ShortenIllustration() {
  return (
    <div aria-hidden className="max-w-sm font-mono text-sm">
      <p className="border-sidebar-active text-sidebar-muted rounded-lg border px-4 py-3 break-all">
        https://exemplo.com/loja/campanhas/2026/natal/ofertas?categoria=presentes&amp;pagina=1
      </p>
      <ArrowDown size={20} className="text-sidebar-muted my-3 ml-4" />
      <div className="bg-sidebar-active rounded-lg p-4">
        <p className="text-lg font-medium">seu.link/natal</p>
        <div className="mt-4 flex h-14 items-end gap-1.5">
          {BARS.map((height) => (
            <span key={height} className="bg-chart-on-dark flex-1 rounded-t-sm" style={{ height: `${height}%` }} />
          ))}
        </div>
      </div>
    </div>
  )
}
