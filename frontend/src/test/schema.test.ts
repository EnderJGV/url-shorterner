import { describe, expect, it } from 'vitest'
import { emptyForm, linkFormSchema, toPayload } from '../schemas/link'

const check = (values: Partial<typeof emptyForm>) =>
  linkFormSchema.safeParse({ ...emptyForm, original_url: 'https://exemplo.com', ...values }).success

describe('linkFormSchema', () => {
  it.each([
    { original_url: 'exemplo.com/pagina' },
    { original_url: 'http://localhost:3000' },
    { custom_alias: 'meu-link_1' },
    { expires_at: '2099-12-31T23:59' },
    { max_clicks: '5' },
  ])('aceita %o', (values) => expect(check(values)).toBe(true))

  it.each([
    { original_url: '' },
    { original_url: 'texto solto' },
    { original_url: 'ftp://exemplo.com' },
    { original_url: 'javascript:alert(1)' },
    { original_url: 'https://exemplo.com/' + 'a'.repeat(2048) },
    { custom_alias: 'ab' },
    { custom_alias: 'promoção' },
    { expires_at: '2020-01-01T00:00' },
    { max_clicks: '0' },
    { max_clicks: '1.5' },
    { max_clicks: '2147483648' },
  ])('recusa %o', (values) => expect(check(values)).toBe(false))
})

describe('toPayload', () => {
  it('completa o https e omite campos vazios', () => {
    expect(toPayload({ ...emptyForm, original_url: 'exemplo.com' })).toEqual({ original_url: 'https://exemplo.com' })
  })

  it('envia a data com fuso e os cliques como número', () => {
    const values = { ...emptyForm, original_url: 'exemplo.com', expires_at: '2099-01-01T10:00', max_clicks: '3' }
    const payload = toPayload(values)
    expect(payload.expires_at).toBe(new Date('2099-01-01T10:00').toISOString())
    expect(payload.max_clicks).toBe(3)
  })
})
