import { ApiError, request } from './links'

export interface User {
  name: string
  email: string
}

export interface Credentials {
  email: string
  password: string
}

const post = <T>(path: string, body?: Credentials) =>
  request<T>(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const login = (credentials: Credentials) => post<User>('login', credentials)
export const register = (account: Credentials & { name: string }) => post<User>('register', account)
export const logout = () => post<void>('logout')

/** null quando ninguém está conectado. */
export const getUser = (signal?: AbortSignal) =>
  request<User>('/api/auth/me', { signal }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  })
