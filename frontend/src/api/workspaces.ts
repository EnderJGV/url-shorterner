import { request } from './links'

export type Role = 'owner' | 'editor' | 'viewer'

export interface Workspace {
  id: number
  name: string
  role: Role
  members: number
  links: number
}

const send = <T>(path: string, method: string, body?: object) =>
  request<T>(`/api/workspaces${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })

export const getWorkspaces = (signal?: AbortSignal) => request<Workspace[]>('/api/workspaces', { signal })
export const createWorkspace = (name: string) => send<Workspace>('', 'POST', { name })
export const renameWorkspace = (id: number, name: string) => send<Workspace>(`/${id}`, 'PATCH', { name })
export const deleteWorkspace = (id: number) => send<void>(`/${id}`, 'DELETE')
