import { API_URL } from '../config'
import { t } from '../i18n'
import { getWorkspaceId } from '../workspace'

export interface Link {
  code: string
  original_url: string
  expires_at: string | null
  max_clicks: number | null
  is_active: boolean
  tags: string[]
  has_password: boolean
  starts_at: string | null
  fallback_url: string | null
  domain: string | null
  deleted_at: string | null
  rules: LinkRule[]
  og_title: string | null
  og_description: string | null
  og_image: string | null
  redirect_type: RedirectType
}

export type RuleKind = 'device' | 'os' | 'country' | 'language' | 'ab'
export type RedirectType = 301 | 302 | 307 | 308

export interface LinkRule {
  kind: RuleKind
  value: string | null
  url: string
  weight: number
}

export interface LinkDetails extends Link {
  created_at: string
  clicks: number
  status: 'active' | 'paused' | 'expired' | 'scheduled'
}

export interface CreateLinkPayload {
  original_url: string
  custom_alias?: string
  expires_at?: string
  max_clicks?: number
  tags?: string[]
  password?: string
  starts_at?: string
  fallback_url?: string
  domain?: string
  rules?: LinkRule[]
  og_title?: string
  og_description?: string
  og_image?: string
  redirect_type?: RedirectType
}

/** Só os campos enviados mudam. `null` remove o limite, a data, a senha ou o domínio. */
export interface LinkChanges {
  original_url?: string
  expires_at?: string | null
  max_clicks?: number | null
  is_active?: boolean
  tags?: string[]
  password?: string | null
  starts_at?: string | null
  fallback_url?: string | null
  domain?: string | null
  rules?: LinkRule[]
  og_title?: string | null
  og_description?: string | null
  og_image?: string | null
  redirect_type?: RedirectType
}

export type LinkField = keyof CreateLinkPayload

const FIELD_MESSAGES: Record<LinkField, string> = {
  original_url: 'Confira a URL.',
  custom_alias: 'Confira o final do link.',
  expires_at: 'Confira a data.',
  max_clicks: 'Confira o limite de cliques.',
  tags: 'Confira as tags.',
  password: 'Use de 4 a 128 caracteres.',
  starts_at: 'Confira a data de início.',
  fallback_url: 'Confira o endereço alternativo.',
  domain: 'Escolha um domínio verificado.',
  rules: 'Confira as regras de destino.',
  og_title: 'Use até 200 caracteres.',
  og_description: 'Use até 500 caracteres.',
  og_image: 'Confira o endereço da imagem.',
  redirect_type: 'Escolha um tipo de redirecionamento.',
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Partial<Record<LinkField, string>> = {},
  ) {
    // As mensagens da API vêm em português: traduz se o idioma for outro
    super(t(message))
  }
}

const OFFLINE = 'Não foi possível falar com o servidor. Verifique se a API está no ar e tente de novo.'

function toApiError(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail

  if (status === 409 && detail === 'Código já está em uso') {
    return new ApiError('Esse final já está em uso.', status, {
      custom_alias: 'Esse final já está em uso. Tente outro.',
    })
  }
  if (status === 422 && Array.isArray(detail)) {
    const fields: Partial<Record<LinkField, string>> = {}
    let own: string | undefined
    for (const { loc, type, msg } of detail as { loc: string[]; type: string; msg: string }[]) {
      // Só as mensagens próprias da API (value_error) vêm em português
      const text = type === 'value_error' ? msg.replace(/^Value error, /, '') : undefined
      own ??= text
      const field = loc[1] as LinkField
      if (field in FIELD_MESSAGES) fields[field] = text ?? FIELD_MESSAGES[field]
    }
    // Fora do formulário de links, a mensagem da API vale para a tela toda
    const message = Object.keys(fields).length === 0 && own ? own : 'Confira os dados e tente de novo.'
    return new ApiError(message, status, fields)
  }
  if (typeof detail === 'string') return new ApiError(detail, status)
  return new ApiError(OFFLINE, status)
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    const workspace = getWorkspaceId()
    const headers = workspace ? { ...(init?.headers as Record<string, string>), 'X-Workspace-Id': workspace } : init?.headers
    response = await fetch(`${API_URL}${path}`, { credentials: 'include', ...init, headers })
  } catch (cause) {
    if (init?.signal?.aborted) throw cause
    throw new ApiError(OFFLINE, 0)
  }
  if (response.status === 204) return undefined as T
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok || body === null) throw toApiError(response.status, body)
  return body as T
}

export const createLink = (payload: CreateLinkPayload) =>
  request<Link>('/api/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

export const getLink = (code: string, signal?: AbortSignal) =>
  request<LinkDetails>(`/api/links/${encodeURIComponent(code)}`, { signal })

export const updateLink = (code: string, changes: LinkChanges) =>
  request<LinkDetails>(`/api/links/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  })

export const deleteLink = (code: string) =>
  request<void>(`/api/links/${encodeURIComponent(code)}`, { method: 'DELETE' })

export type StatsDays = 7 | 30 | 90
/** Os últimos dias, contando hoje, ou datas escolhidas (AAAA-MM-DD, inclusive). */
export type StatsPeriod = { days: StatsDays } | { start: string; end: string }
export type Device = 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown'

export interface Stats {
  total: number
  period_total: number
  /** Soma dos visitantes únicos de cada dia. */
  unique_visitors?: number
  /** Período anterior, de mesmo tamanho e até esta mesma hora. */
  previous_total: number
  last_access: string | null
  by_day: { date: string; clicks: number; visitors?: number }[]
  /** Só horários com acessos. weekday: 1 é segunda-feira. */
  by_hour: { weekday: number; hour: number; clicks: number }[]
  devices: { device: Device; clicks: number }[]
  browsers?: { browser: string | null; clicks: number }[]
  systems?: { system: string | null; clicks: number }[]
  // Nulo reúne os acessos sem aquela informação
  countries: { country: string | null; clicks: number }[]
  regions: { country: string | null; region: string | null; clicks: number }[]
  cities: { country: string | null; region: string | null; city: string | null; clicks: number }[]
  sources: { source: string | null; clicks: number }[]
  campaigns: { campaign: string | null; clicks: number }[]
  targets?: { target: string | null; clicks: number }[]
}

export interface Overview extends Stats {
  links_total: number
  links_active: number
  top_links: { code: string; original_url: string; clicks: number }[]
}

export const listLinks = (signal?: AbortSignal) => request<LinkDetails[]>('/api/links', { signal })

const statsQuery = (period: StatsPeriod) => {
  // O fuso define em que dia cada acesso é contado
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const range = 'days' in period ? { days: String(period.days) } : period
  return new URLSearchParams({ ...range, tz })
}

export const getLinkStats = (code: string, period: StatsPeriod, signal?: AbortSignal) =>
  request<Stats>(`/api/links/${encodeURIComponent(code)}/stats?${statsQuery(period)}`, { signal })

export const getOverview = (period: StatsPeriod, signal?: AbortSignal) =>
  request<Overview>(`/api/stats?${statsQuery(period)}`, { signal })

export function clicksCsvUrl(period: StatsPeriod, code?: string) {
  const query = statsQuery(period)
  if (code) query.set('code', code)
  // Baixado pelo navegador, sem o cabeçalho do espaço
  const workspace = getWorkspaceId()
  if (workspace) query.set('workspace', workspace)
  return `${API_URL}/api/clicks.csv?${query}`
}

export interface AuditItem {
  id: number
  action: string
  user_name: string | null
  link_code: string | null
  data: Record<string, unknown>
  created_at: string
}

export const getAudit = (params: { code?: string; before?: number; limit?: number }, signal?: AbortSignal) => {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, String(value))
  return request<{ items: AuditItem[]; next_before: number | null }>(`/api/audit?${query}`, { signal })
}

export interface Tag {
  id: number
  name: string
  color: string
  links: number
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const listTrash = (signal?: AbortSignal) => request<LinkDetails[]>('/api/links?trash=true', { signal })
export const restoreLink = (code: string) =>
  request<LinkDetails>(`/api/links/${encodeURIComponent(code)}/restore`, { method: 'POST' })
export const purgeLink = (code: string) =>
  request<void>(`/api/links/${encodeURIComponent(code)}?permanent=true`, { method: 'DELETE' })

export type BatchActionName = 'pause' | 'resume' | 'delete' | 'restore' | 'purge' | 'add_tag' | 'remove_tag'
export const batchLinks = (codes: string[], action: BatchActionName, tag?: string) =>
  request<{ updated: number }>('/api/links/batch', json('POST', { codes, action, ...(tag && { tag }) }))

export interface BulkResult {
  index: number
  code: string | null
  error: string | null
}
export const bulkCreate = (links: CreateLinkPayload[]) => request<BulkResult[]>('/api/links/bulk', json('POST', { links }))

export const listTags = (signal?: AbortSignal) => request<Tag[]>('/api/tags', { signal })
export const updateTag = (id: number, changes: { name?: string; color?: string }) =>
  request<Tag>(`/api/tags/${id}`, json('PATCH', changes))
export const deleteTag = (id: number) => request<void>(`/api/tags/${id}`, { method: 'DELETE' })

export interface Alert {
  id: number
  kind: 'clicks_over' | 'expiring_soon'
  threshold: number
  channel: 'email' | 'webhook'
  created_at: string
  fired_at: string | null
}

export const listAlerts = (code: string, signal?: AbortSignal) =>
  request<Alert[]>(`/api/links/${encodeURIComponent(code)}/alerts`, { signal })
export const createAlert = (code: string, alert: Pick<Alert, 'kind' | 'threshold' | 'channel'>) =>
  request<Alert>(`/api/links/${encodeURIComponent(code)}/alerts`, json('POST', alert))
export const deleteAlert = (id: number) => request<void>(`/api/alerts/${id}`, { method: 'DELETE' })

export interface CompareSeries {
  code: string
  total: number
  by_day: { date: string; clicks: number }[]
}
export const compareLinks = (codes: string[], period: StatsPeriod, signal?: AbortSignal) => {
  const query = statsQuery(period)
  query.set('codes', codes.join(','))
  return request<CompareSeries[]>(`/api/stats/compare?${query}`, { signal })
}
