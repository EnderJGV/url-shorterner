import { ApiError, request } from './links'

export interface User {
  name: string
  email: string
  email_verified: boolean
  timezone?: string
}

export interface Credentials {
  email: string
  password: string
}

const post = <T>(path: string, body?: object) =>
  request<T>(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const login = (credentials: Credentials) => post<User>('login', credentials)
export const register = (account: Credentials & { name: string }) => post<User>('register', account)
export const logout = () => post<void>('logout')
export const forgotPassword = (email: string) => post<void>('forgot-password', { email })
export const resetPassword = (token: string, password: string) => post<User>('reset-password', { token, password })
export const verifyEmail = (token: string) => post<User>('verify-email', { token })
export const resendVerification = () => post<void>('resend-verification')
export const updateAccount = (changes: { timezone: string }) =>
  request<User>('/api/auth/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) })

/** null quando ninguém está conectado. */
export const getUser = (signal?: AbortSignal) =>
  request<User>('/api/auth/me', { signal }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  })
