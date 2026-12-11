import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getUser, logout } from '../api/auth'
import { setUser, USER_KEY } from '../queryClient'

export const useUser = () => useQuery({ queryKey: USER_KEY, queryFn: ({ signal }) => getUser(signal) })

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logout,
    networkMode: 'always',
    onSuccess: () => setUser(queryClient, null),
  })
}
