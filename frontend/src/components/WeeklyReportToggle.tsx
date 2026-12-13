import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { setPreferences } from '../api/workspaces'
import { WORKSPACES_KEY } from '../queryClient'
import { toast } from './Toaster'
import { useCurrentWorkspace } from './WorkspaceSwitcher'

/** Liga ou desliga o resumo semanal por e-mail deste espaço, só para quem está conectado. */
export function WeeklyReportToggle() {
  const workspace = useCurrentWorkspace()
  const queryClient = useQueryClient()
  const toggle = useMutation({
    mutationFn: (on: boolean) => setPreferences(workspace!.id, on),
    onSuccess: (updated) => {
      toast(updated.weekly_report ? 'Você vai receber o resumo toda segunda de manhã.' : 'Resumo semanal desligado.')
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_KEY })
    },
  })
  if (!workspace) return null
  const on = Boolean(workspace.weekly_report)
  return (
    <label className="btn-quiet cursor-pointer" title="Resumo dos acessos da semana, toda segunda às 8h">
      <Mail size={16} aria-hidden />
      Resumo semanal
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={toggle.isPending}
        onChange={(event) => toggle.mutate(event.target.checked)}
        className="accent-accent size-4"
      />
    </label>
  )
}
