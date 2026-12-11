import { useQueryClient } from '@tanstack/react-query'

/** Busca de novo tudo o que mostra links: lista, detalhes e dashboard. */
export function useRefreshLinks() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['links'] })
    void queryClient.invalidateQueries({ queryKey: ['overview'] })
  }
}
