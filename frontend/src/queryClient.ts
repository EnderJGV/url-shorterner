import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import type { User } from './api/auth'
import { ApiError } from './api/links'
import { getWorkspaceId, setWorkspaceId } from './workspace'

export const USER_KEY = ['user']

/** Troca quem está conectado e descarta os dados da conta anterior. */
export function setUser(queryClient: QueryClient, user: User | null) {
  // Outra conta não participa dos espaços da anterior
  if (user === null) setWorkspaceId(null)
  queryClient.setQueryData(USER_KEY, user)
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== USER_KEY[0] })
}

export const WORKSPACES_KEY = ['workspaces']
// Mensagem da API quando o espaço escolhido não é da conta (src/app/auth.py)
const NOT_A_MEMBER = 'Você não participa deste espaço.'

const keeps = (key: readonly unknown[]) => key[0] === USER_KEY[0] || key[0] === WORKSPACES_KEY[0]

/** Troca de espaço. O painel é montado de novo (useWorkspaceId) e busca os dados do novo espaço. */
export function switchWorkspace(queryClient: QueryClient, id: number | null) {
  setWorkspaceId(id)
  queryClient.removeQueries({ predicate: ({ queryKey }) => !keeps(queryKey) })
  void queryClient.invalidateQueries({ queryKey: WORKSPACES_KEY })
}

export function createQueryClient(): QueryClient {
  // O login pode vencer com o painel aberto: qualquer 401 leva à tela de entrada
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.status === 401) setUser(queryClient, null)
    // O espaço guardado foi excluído ou a pessoa saiu dele: volta ao primeiro
    else if (error instanceof ApiError && error.status === 403 && error.message === NOT_A_MEMBER && getWorkspaceId()) {
      switchWorkspace(queryClient, null)
    }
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
