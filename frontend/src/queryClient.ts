import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import type { User } from './api/auth'
import { ApiError } from './api/links'

export const USER_KEY = ['user']

/** Troca quem está conectado e descarta os dados da conta anterior. */
export function setUser(queryClient: QueryClient, user: User | null) {
  queryClient.setQueryData(USER_KEY, user)
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== USER_KEY[0] })
}

export function createQueryClient(): QueryClient {
  // O login pode vencer com o painel aberto: qualquer 401 leva à tela de entrada
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.status === 401) setUser(queryClient, null)
  }
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Ao voltar para a aba depois de abrir um link, os cliques são atualizados
        refetchOnWindowFocus: 'always',
        retry: (failures, error) =>
          !(error instanceof ApiError && [401, 404].includes(error.status)) && failures < 1,
      },
    },
  })
  return queryClient
}
