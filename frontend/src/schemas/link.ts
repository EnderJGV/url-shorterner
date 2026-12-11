import { z } from 'zod'
import type { CreateLinkPayload, Link, LinkChanges } from '../api/links'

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
})

export const linkFormSchema = createLinkFormSchema()

export type LinkFormValues = z.infer<typeof linkFormSchema>

export const emptyForm: LinkFormValues = { original_url: '', custom_alias: '', expires_at: '', max_clicks: '' }

export function toPayload(values: LinkFormValues): CreateLinkPayload {
  return {
    original_url: normalizeUrl(values.original_url),
    ...(values.custom_alias && { custom_alias: values.custom_alias }),
    // O campo é no horário local; a API exige o fuso
    ...(values.expires_at && { expires_at: new Date(values.expires_at).toISOString() }),
    ...(values.max_clicks && { max_clicks: Number(values.max_clicks) }),
  }
}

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
})

/** Só o que mudou. Campo esvaziado vira `null`, que remove o limite. */
export function toChanges(values: LinkFormValues, initial: LinkFormValues): LinkChanges {
  const { original_url, expires_at = null, max_clicks = null } = toPayload(values)
  return {
    ...(values.original_url !== initial.original_url && { original_url }),
    ...(values.expires_at !== initial.expires_at && { expires_at }),
    ...(values.max_clicks !== initial.max_clicks && { max_clicks }),
  }
}
