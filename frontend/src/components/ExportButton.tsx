import { Download } from 'lucide-react'
import { clicksCsvUrl, type StatsDays } from '../api/links'

export function ExportButton({ days, code }: { days: StatsDays; code?: string }) {
  return (
    <a href={clicksCsvUrl(days, code)} download title="Acessos do período em CSV, para planilhas" className="btn-quiet">
      <Download size={16} aria-hidden />
      Exportar
    </a>
  )
}
