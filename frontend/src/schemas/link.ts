import { z } from 'zod'
import type { CreateLinkPayload, Link, LinkChanges, LinkRule, RedirectType, RuleKind } from '../api/links'

/** Aceita "exemplo.com" e completa com https://. */
export function normalizeUrl(value: string): string {
  const trimmed = value.trim()
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(normalizeUrl(value))
    return ['http:', 'https:'].includes(url.protocol) && /\.|^localhost$|^\[/.test(url.hostname)
  } catch {
    return false
  }
}

const MAX_INTEGER = 2_147_483_647

/**
 * Mesmas regras de src/app/schemas.py, no backend.
 * Ao editar, a data atual do link é aceita mesmo que já tenha passado.
 */
export const createLinkFormSchema = (currentExpiry = '') => z.object({
  original_url: z
    .string()
    .trim()
    .min(1, 'Cole a URL que você quer encurtar.')
    .refine((v) => v === '' || isHttpUrl(v), 'Use um endereço válido, como https://exemplo.com.')
    .refine((v) => normalizeUrl(v).length <= 2048, 'A URL pode ter no máximo 2048 caracteres.'),
  custom_alias: z
    .string()
    .trim()
    .regex(/^([a-zA-Z0-9_-]{3,20})?$/, 'Use de 3 a 20 letras sem acento, números, _ ou -.'),
  expires_at: z
    .string()
    .refine((v) => v === '' || v === currentExpiry || new Date(v).getTime() > Date.now(), 'Escolha uma data no futuro.'),
  max_clicks: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= MAX_INTEGER),
      'Use um número inteiro a partir de 1.',
    ),
  tags: z
    .string()
    .refine((v) => splitTags(v).every((tag) => tag.length <= 40), 'Cada tag pode ter até 40 caracteres.')
    .refine((v) => splitTags(v).length <= 20, 'Use até 20 tags.'),
  password: z.string().refine((v) => v === '' || (v.length >= 4 && v.length <= 128), 'Use de 4 a 128 caracteres.'),
  remove_password: z.boolean(),
  starts_at: z.string(),
  fallback_url: z
    .string()
    .trim()
    .refine((v) => v === '' || isHttpUrl(v), 'Use um endereço válido, como https://exemplo.com.'),
  domain: z.string(),
  rules: z
    .array(
      z.object({
        kind: z.enum(['device', 'os', 'country', 'language', 'ab']),
        value: z.string().trim(),
        url: z.string().trim().refine(isHttpUrl, 'Use um endereço válido.'),
        weight: z.string().trim(),
      }).superRefine((rule, ctx) => {
        if (rule.kind === 'ab') {
          const weight = Number(rule.weight)
          if (!/^\d+$/.test(rule.weight) || weight < 1 || weight > 100)
            ctx.addIssue({ code: 'custom', path: ['weight'], message: 'Use de 1 a 100.' })
        } else if (!rule.value) ctx.addIssue({ code: 'custom', path: ['value'], message: 'Escolha o valor.' })
        else if (rule.kind === 'country' && !/^[a-zA-Z]{2}$/.test(rule.value))
          ctx.addIssue({ code: 'custom', path: ['value'], message: 'Use 2 letras, como BR.' })
      }),
    )
    .max(20, 'Use até 20 regras.')
    .refine((rules) => rules.filter((r) => r.kind === 'ab').reduce((sum, r) => sum + Number(r.weight || 0), 0) <= 100, 'Os pesos do teste A/B somam mais de 100%.'),
  og_title: z.string().max(200, 'Use até 200 caracteres.'),
  og_description: z.string().max(500, 'Use até 500 caracteres.'),
  og_image: z.string().trim().refine((v) => v === '' || isHttpUrl(v), 'Use um endereço válido.'),
  redirect_type: z.enum(['301', '302', '307', '308']),
}).refine((v) => !v.starts_at || !v.expires_at || new Date(v.starts_at) < new Date(v.expires_at), {
  message: 'O início precisa ser antes da expiração.',
  path: ['starts_at'],
})

export const linkFormSchema = createLinkFormSchema()

export type LinkFormValues = z.infer<typeof linkFormSchema>

export const emptyForm: LinkFormValues = {
  original_url: '',
  custom_alias: '',
  expires_at: '',
  max_clicks: '',
  tags: '',
  password: '',
  remove_password: false,
  starts_at: '',
  fallback_url: '',
  domain: '',
  rules: [],
  og_title: '',
  og_description: '',
  og_image: '',
  redirect_type: '307',
}

/** "promo, instagram" vira ["promo", "instagram"], sem repetir. */
export function splitTags(value: string): string[] {
  return [...new Set(value.split(',').map((tag) => tag.trim()).filter(Boolean))]
}

export function toPayload(values: LinkFormValues): CreateLinkPayload {
  return {
    original_url: normalizeUrl(values.original_url),
    ...(values.custom_alias && { custom_alias: values.custom_alias }),
    // O campo é no horário local; a API exige o fuso
    ...(values.expires_at && { expires_at: new Date(values.expires_at).toISOString() }),
    ...(values.max_clicks && { max_clicks: Number(values.max_clicks) }),
    ...(values.tags.trim() && { tags: splitTags(values.tags) }),
    ...(values.password && { password: values.password }),
    ...(values.starts_at && { starts_at: new Date(values.starts_at).toISOString() }),
    ...(values.fallback_url.trim() && { fallback_url: normalizeUrl(values.fallback_url) }),
    ...(values.domain && { domain: values.domain }),
    ...(values.rules.length > 0 && { rules: toRules(values.rules) }),
    ...(values.og_title.trim() && { og_title: values.og_title.trim() }),
    ...(values.og_description.trim() && { og_description: values.og_description.trim() }),
    ...(values.og_image.trim() && { og_image: normalizeUrl(values.og_image) }),
    ...(values.redirect_type !== '307' && { redirect_type: Number(values.redirect_type) as RedirectType }),
  }
}

type RuleValues = LinkFormValues['rules']

function toRules(rules: RuleValues): LinkRule[] {
  return rules.map(({ kind, value, url, weight }) => ({
    kind,
    value: kind === 'ab' ? null : value,
    url: normalizeUrl(url),
    weight: kind === 'ab' ? Number(weight) : 0,
  }))
}

const fromRules = (rules: LinkRule[]): RuleValues =>
  rules.map(({ kind, value, url, weight }) => ({ kind: kind as RuleKind, value: value ?? '', url, weight: kind === 'ab' ? String(weight) : '' }))

/** Data no formato do campo datetime-local, no horário do navegador. */
function toLocalInput(iso: string): string {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export const toFormValues = (link: Link): LinkFormValues => ({
  original_url: link.original_url,
  custom_alias: '',
  expires_at: link.expires_at ? toLocalInput(link.expires_at) : '',
  max_clicks: link.max_clicks === null ? '' : String(link.max_clicks),
  tags: link.tags.join(', '),
  password: '',
  remove_password: false,
  starts_at: link.starts_at ? toLocalInput(link.starts_at) : '',
  fallback_url: link.fallback_url ?? '',
  domain: link.domain ?? '',
  rules: fromRules(link.rules ?? []),
  og_title: link.og_title ?? '',
  og_description: link.og_description ?? '',
  og_image: link.og_image ?? '',
  redirect_type: String(link.redirect_type ?? 307) as LinkFormValues['redirect_type'],
})

/** Só o que mudou. Campo esvaziado vira `null`, que remove o limite. */
export function toChanges(values: LinkFormValues, initial: LinkFormValues): LinkChanges {
  const payload = toPayload(values)
  const { original_url, expires_at = null, max_clicks = null, starts_at = null, fallback_url = null } = payload
  const changed = (field: keyof LinkFormValues) => values[field] !== initial[field]
  return {
    ...(changed('original_url') && { original_url }),
    ...(changed('expires_at') && { expires_at }),
    ...(changed('max_clicks') && { max_clicks }),
    ...(changed('tags') && { tags: splitTags(values.tags) }),
    ...(changed('starts_at') && { starts_at }),
    ...(changed('fallback_url') && { fallback_url }),
    ...(changed('domain') && { domain: values.domain || null }),
    ...(JSON.stringify(values.rules) !== JSON.stringify(initial.rules) && { rules: toRules(values.rules) }),
    ...(changed('og_title') && { og_title: values.og_title.trim() || null }),
    ...(changed('og_description') && { og_description: values.og_description.trim() || null }),
    ...(changed('og_image') && { og_image: values.og_image.trim() ? normalizeUrl(values.og_image) : null }),
    ...(changed('redirect_type') && { redirect_type: Number(values.redirect_type) as RedirectType }),
    // Senha vazia mantém a atual
    ...(values.remove_password ? { password: null } : values.password && { password: values.password }),
  }
}
