import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api/links'

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // Ao voltar para a aba depois de abrir um link, os cliques são atualizados
        refetchOnWindowFocus: 'always',
        retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 1,
      },
    },
  })
