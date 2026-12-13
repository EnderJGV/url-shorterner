import { useQueryClient } from '@tanstack/react-query'

/** Busca de novo tudo o que mostra links: lista, detalhes, dashboard e atividade. */
export function useRefreshLinks() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['links'] })
    void queryClient.invalidateQueries({ queryKey: ['overview'] })
    void queryClient.invalidateQueries({ queryKey: ['audit'] })
  }
}
