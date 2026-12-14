import { request } from './links'

export type Role = 'owner' | 'editor' | 'viewer'

export interface Workspace {
  id: number
  name: string
  role: Role
  members: number
  links: number
  weekly_report?: boolean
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
export const setPreferences = (id: number, weekly_report: boolean) =>
  send<Workspace>(`/${id}/preferences`, 'PUT', { weekly_report })

export interface Member {
  user_id: number
  name: string
  email: string
  role: Role
}

export interface Invite {
  id: number
  email: string
  role: Role
  expires_at: string
}

export interface InvitePreview {
  workspace: string
  invited_by: string | null
  email: string
  role: Role
}

export const getTeam = (id: number, signal?: AbortSignal) =>
  request<{ members: Member[]; invites: Invite[] }>(`/api/workspaces/${id}/members`, { signal })
export const inviteMember = (id: number, email: string, role: Role) =>
  send<Invite>(`/${id}/invites`, 'POST', { email, role })
export const revokeInvite = (id: number, inviteId: number) => send<void>(`/${id}/invites/${inviteId}`, 'DELETE')
export const changeRole = (id: number, userId: number, role: Role) =>
  send<Member>(`/${id}/members/${userId}`, 'PATCH', { role })
export const removeMember = (id: number, userId: number) => send<void>(`/${id}/members/${userId}`, 'DELETE')

export const previewInvite = (token: string, signal?: AbortSignal) =>
  request<InvitePreview>(`/api/invites/${encodeURIComponent(token)}`, { signal })
export const acceptInvite = (token: string) =>
  request<Workspace>('/api/invites/accept', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

export interface ApiKey {
  id: number
  name: string
  prefix: string
  role: Role
  created_by: string | null
  created_at: string
  last_used_at: string | null
}

export const getApiKeys = (id: number, signal?: AbortSignal) => request<ApiKey[]>(`/api/workspaces/${id}/api-keys`, { signal })
export const createApiKey = (id: number, name: string, role: Role) =>
  send<ApiKey & { token: string }>(`/${id}/api-keys`, 'POST', { name, role })
export const revokeApiKey = (id: number, keyId: number) => send<void>(`/${id}/api-keys/${keyId}`, 'DELETE')

export const WEBHOOK_EVENTS = ['link.created', 'link.updated', 'link.deleted', 'click.created'] as const
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

export interface Webhook {
  id: number
  url: string
  events: WebhookEvent[]
  active: boolean
  failures: number
  created_at: string
}

export interface Delivery {
  id: number
  event: string
  status: 'pending' | 'delivered' | 'failed'
  attempts: number
  last_status_code: number | null
  last_error: string | null
  created_at: string
  next_attempt_at: string
}

export const getWebhooks = (id: number, signal?: AbortSignal) => request<Webhook[]>(`/api/workspaces/${id}/webhooks`, { signal })
export const createWebhook = (id: number, url: string, events: WebhookEvent[]) =>
  send<Webhook & { secret: string }>(`/${id}/webhooks`, 'POST', { url, events })
export const updateWebhook = (id: number, hookId: number, changes: Partial<Pick<Webhook, 'url' | 'events' | 'active'>>) =>
  send<Webhook>(`/${id}/webhooks/${hookId}`, 'PATCH', changes)
export const deleteWebhook = (id: number, hookId: number) => send<void>(`/${id}/webhooks/${hookId}`, 'DELETE')
export const testWebhook = (id: number, hookId: number) => send<Delivery>(`/${id}/webhooks/${hookId}/test`, 'POST')
export const getDeliveries = (id: number, hookId: number, signal?: AbortSignal) =>
  request<Delivery[]>(`/api/workspaces/${id}/webhooks/${hookId}/deliveries`, { signal })

export interface Domain {
  id: number
  hostname: string
  verified: boolean
  txt_name: string
  txt_value: string
  created_at: string
}

export const getDomains = (id: number, signal?: AbortSignal) => request<Domain[]>(`/api/workspaces/${id}/domains`, { signal })
export const addDomain = (id: number, hostname: string) => send<Domain>(`/${id}/domains`, 'POST', { hostname })
export const verifyDomain = (id: number, domainId: number) => send<Domain>(`/${id}/domains/${domainId}/verify`, 'POST')
export const removeDomain = (id: number, domainId: number) => send<void>(`/${id}/domains/${domainId}`, 'DELETE')
