import { Download } from 'lucide-react'
import { clicksCsvUrl, type StatsPeriod } from '../api/links'

export function ExportButton({ period, code }: { period: StatsPeriod; code?: string }) {
  return (
    <a href={clicksCsvUrl(period, code)} download title="Acessos do período em CSV, para planilhas" className="btn-quiet rounded-full">
      <Download size={16} aria-hidden />
      Exportar
    </a>
  )
}
