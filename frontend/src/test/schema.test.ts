import { describe, expect, it } from 'vitest'
import { createLinkFormSchema, emptyForm, linkFormSchema, splitTags, toChanges, toFormValues, toPayload } from '../schemas/link'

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

describe('edição', () => {
  const link = {
    code: 'promo',
    original_url: 'https://exemplo.com/',
    expires_at: '2020-01-01T12:34:56Z',
    max_clicks: 5,
    is_active: true,
    tags: ['promo'],
    has_password: true,
    starts_at: null,
    fallback_url: null,
    domain: null,
    deleted_at: null,
    rules: [],
    og_title: null,
    og_description: null,
    og_image: null,
    redirect_type: 307 as const,
  }
  const initial = toFormValues(link)

  it('não envia nada quando nada muda, mesmo com segundos na data', () => {
    expect(new Date(initial.expires_at).toISOString()).toBe('2020-01-01T12:34:00.000Z')
    expect(toChanges(initial, initial)).toEqual({})
  })

  it('campo vazio remove o limite', () => {
    expect(toChanges({ ...initial, expires_at: '', max_clicks: '' }, initial)).toEqual({
      expires_at: null,
      max_clicks: null,
    })
  })

  it('aceita a data vencida que já estava no link, mas não outra', () => {
    const schema = createLinkFormSchema(initial.expires_at)
    expect(schema.safeParse(initial).success).toBe(true)
    expect(schema.safeParse({ ...initial, expires_at: '2021-01-01T00:00' }).success).toBe(false)
  })
})

describe('Campos extras do link', () => {
  const base = {
    code: 'x', original_url: 'https://a.com/', expires_at: null, max_clicks: null, is_active: true,
    tags: ['a', 'b'], has_password: true, starts_at: null, fallback_url: null, domain: 'go.a.com', deleted_at: null,
    rules: [{ kind: 'os' as const, value: 'ios', url: 'https://apps.apple.com/x', weight: 0 }],
    og_title: null, og_description: null, og_image: null, redirect_type: 307 as const,
  }
  const initial = toFormValues(base)

  it('separa as tags por vírgula, sem repetir', () => {
    expect(splitTags(' a, b ,a,, c ')).toEqual(['a', 'b', 'c'])
  })

  it('senha vazia mantém a atual, e remover manda null', () => {
    expect(toChanges(initial, initial)).toEqual({})
    expect(toChanges({ ...initial, password: 'nova-senha' }, initial)).toEqual({ password: 'nova-senha' })
    expect(toChanges({ ...initial, remove_password: true }, initial)).toEqual({ password: null })
  })

  it('envia tags, domínio e página alternativa que mudaram', () => {
    expect(toChanges({ ...initial, tags: 'b', domain: '', fallback_url: 'exemplo.com/fim' }, initial)).toEqual({
      tags: ['b'],
      domain: null,
      fallback_url: 'https://exemplo.com/fim',
    })
  })

  it('o início precisa vir antes da expiração', () => {
    const result = linkFormSchema.safeParse({ ...emptyForm, original_url: 'a.com', starts_at: '2099-02-01T10:00', expires_at: '2099-01-01T10:00' })
    expect(result.success).toBe(false)
  })
})

describe('Regras de destino', () => {
  it('converte regras do formulário para a API e só envia se mudarem', () => {
    const link = {
      code: 'x', original_url: 'https://a.com/', expires_at: null, max_clicks: null, is_active: true, tags: [],
      has_password: false, starts_at: null, fallback_url: null, domain: null, deleted_at: null,
      rules: [{ kind: 'ab' as const, value: null, url: 'https://b.com/', weight: 30 }],
      og_title: null, og_description: null, og_image: null, redirect_type: 307 as const,
    }
    const initial = toFormValues(link)
    expect(initial.rules).toEqual([{ kind: 'ab', value: '', url: 'https://b.com/', weight: '30' }])
    expect(toChanges(initial, initial)).toEqual({})
    const values = { ...initial, rules: [...initial.rules, { kind: 'os' as const, value: 'android', url: 'play.google.com/x', weight: '' }], redirect_type: '301' as const }
    expect(toChanges(values, initial)).toEqual({
      rules: [
        { kind: 'ab', value: null, url: 'https://b.com/', weight: 30 },
        { kind: 'os', value: 'android', url: 'https://play.google.com/x', weight: 0 },
      ],
      redirect_type: 301,
    })
  })

  it('recusa pesos A/B acima de 100%', () => {
    const rule = (weight: string) => ({ kind: 'ab' as const, value: '', url: 'https://b.com', weight })
    expect(linkFormSchema.safeParse({ ...emptyForm, original_url: 'a.com', rules: [rule('60'), rule('50')] }).success).toBe(false)
    expect(linkFormSchema.safeParse({ ...emptyForm, original_url: 'a.com', rules: [rule('60'), rule('40')] }).success).toBe(true)
  })
})

describe('QR code', () => {
  it('mede o contraste entre a cor e o fundo', async () => {
    const { contrast } = await import('../components/QrButton')
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#ffff00', '#ffffff')).toBeLessThan(4)
  })
})

describe('Idioma', () => {
  it('traduz pelo texto em português e mantém o que não tem tradução', async () => {
    const { setLocale, t } = await import('../i18n')
    setLocale('en')
    expect(t('Novo link')).toBe('New link')
    expect(t('Olá, {name}. Veja como estão os seus links.', { name: 'Ana' })).toBe('Hi, Ana. Here is how your links are doing.')
    expect(t('Texto sem tradução')).toBe('Texto sem tradução')
    expect(document.documentElement.lang).toBe('en')
    setLocale('pt-BR')
    expect(t('Novo link')).toBe('Novo link')
  })

  it('traduz para o espanhol', async () => {
    const { setLocale, t } = await import('../i18n')
    setLocale('es')
    expect(t('Novo link')).toBe('Nuevo enlace')
    expect(t('Olá, {name}. Veja como estão os seus links.', { name: 'Ana' })).toBe('Hola, Ana. Así van tus enlaces.')
    expect(t('Texto sem tradução')).toBe('Texto sem tradução')
    expect(document.documentElement.lang).toBe('es')
  })

  it('cada chave das traduções é um texto em português com as mesmas variáveis', async () => {
    const { en } = await import('../locales/en')
    const { es } = await import('../locales/es')
    for (const dictionary of [en, es]) {
      for (const [pt, translated] of Object.entries(dictionary)) {
        expect(translated.match(/\{\w+\}/g) ?? []).toEqual(pt.match(/\{\w+\}/g) ?? [])
      }
    }
  })

  it('o espanhol traduz os mesmos textos que o inglês', async () => {
    const { en } = await import('../locales/en')
    const { es } = await import('../locales/es')
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort())
  })
})
