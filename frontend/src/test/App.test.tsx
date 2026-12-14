import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { LinkDetails, Overview, Stats } from '../api/links'
import { App } from '../App'
import { axisStep } from '../components/DailyChart'
import { parseRoute } from '../hooks/useHashRoute'
import { createQueryClient } from '../queryClient'

const promo: LinkDetails = {
  code: 'promo',
  original_url: 'https://exemplo.com/',
  expires_at: null,
  max_clicks: 5,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  clicks: 2,
  status: 'active',
  tags: [],
  has_password: false,
  starts_at: null,
  fallback_url: null,
  domain: null,
  deleted_at: null,
  rules: [],
  og_title: null,
  og_description: null,
  og_image: null,
  redirect_type: 307,
}
const old: LinkDetails = { ...promo, code: 'antigo', original_url: 'https://velho.com/', clicks: 5, status: 'expired' }

const stats: Stats = {
  total: 12,
  period_total: 10,
  previous_total: 8,
  by_hour: [
    { weekday: 5, hour: 14, clicks: 7 },
    { weekday: 1, hour: 9, clicks: 3 },
  ],
  last_access: '2026-12-11T15:00:00Z',
  by_day: [
    { date: '2026-12-09', clicks: 3 },
    { date: '2026-12-10', clicks: 0 },
    { date: '2026-12-11', clicks: 7 },
  ],
  devices: [
    { device: 'mobile', clicks: 9 },
    { device: 'bot', clicks: 1 },
  ],
  countries: [
    { country: 'BR', clicks: 8 },
    { country: null, clicks: 2 },
  ],
  regions: [
    { country: 'BR', region: 'Bahia', clicks: 5 },
    { country: 'BR', region: null, clicks: 3 },
    { country: null, region: null, clicks: 2 },
  ],
  cities: [{ country: 'BR', region: 'Bahia', city: 'Salvador', clicks: 5 }],
  sources: [
    { source: 'instagram', clicks: 6 },
    { source: null, clicks: 3 },
    { source: 'blog.exemplo.com', clicks: 1 },
  ],
  campaigns: [{ campaign: null, clicks: 10 }],
}
const overview: Overview = {
  ...stats,
  links_total: 4,
  links_active: 3,
  top_links: [{ code: 'promo', original_url: 'https://exemplo.com/', clicks: 8 }],
}
const noClicks = { period_total: 0, by_day: stats.by_day.map((day) => ({ ...day, clicks: 0 })), devices: [], by_hour: [] }

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const ana = { name: 'Ana', email: 'ana@exemplo.com', email_verified: true }
const unauthorized = () => json(401, { detail: 'Entre para continuar.' })
const notFound = () => json(404, { detail: 'Link não encontrado' })

type Handler = (url?: string, init?: RequestInit) => Response | Promise<Response>

function setup(hash: string, handlers: Partial<Record<'overview' | 'list' | 'link' | 'stats' | 'post' | 'patch' | 'delete' | 'me' | 'login' | 'register' | 'logout' | 'forgot-password' | 'reset-password' | 'verify-email' | 'resend-verification' | 'workspaces' | 'team', Handler>> = {}) {
  window.location.hash = hash
  const api = {
    overview: () => json(200, overview),
    list: () => json(200, [promo, old]),
    link: () => json(200, promo),
    stats: () => json(200, stats),
    post: () => json(201, promo),
    patch: () => json(200, promo),
    delete: () => new Response(null, { status: 204 }),
    me: () => json(200, ana),
    login: () => json(200, ana),
    register: () => json(201, ana),
    logout: () => new Response(null, { status: 204 }),
    'forgot-password': () => new Response(null, { status: 204 }),
    'reset-password': () => json(200, ana),
    'verify-email': () => json(200, ana),
    'resend-verification': () => new Response(null, { status: 204 }),
    workspaces: () => json(200, [{ id: 1, name: 'Ana', role: 'owner', members: 1, links: 2 }]),
    team: () => json(200, { members: [{ user_id: 1, name: 'Ana', email: 'ana@exemplo.com', role: 'owner' }], invites: [] }),
    ...handlers,
  }
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const auth = /^\/api\/auth\/(me|login|register|logout|forgot-password|reset-password|verify-email|resend-verification)$/.exec(url)?.[1] as 'me' | undefined
    if (auth) return api[auth]()
    if (url === '/api/workspaces') return api.workspaces()
    if (url === '/api/tags' || url.endsWith('/domains') || url.endsWith('/alerts')) return json(200, [])
    if (url.startsWith('/api/audit')) return json(200, { items: [], next_before: null })
    if (url.startsWith('/api/stats/compare'))
      return json(200, [
        { code: 'promo', total: 3, by_day: [{ date: '2026-12-10', clicks: 1 }, { date: '2026-12-11', clicks: 2 }] },
        { code: 'antigo', total: 1, by_day: [{ date: '2026-12-10', clicks: 0 }, { date: '2026-12-11', clicks: 1 }] },
      ])
    if (url.startsWith('/api/workspaces/') || url.startsWith('/api/invites/')) return api.team(url, init)
    if (init?.method === 'POST') return api.post()
    if (init?.method === 'PATCH') return api.patch()
    if (init?.method === 'DELETE') return api.delete()
    if (url.startsWith('/api/stats?')) return api.overview()
    if (url === '/api/links') return api.list()
    return url.includes('/stats?') ? api.stats() : api.link()
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  )
  return { fetchMock, user: userEvent.setup() }
}

type User = ReturnType<typeof userEvent.setup>

async function submit(user: User, url = 'exemplo.com') {
  const menu = await screen.findByRole('complementary')
  await user.click(within(menu).getByRole('link', { name: 'Novo link' }))
  if (url) await user.type(screen.getByLabelText('URL original'), url)
  await user.click(screen.getByRole('button', { name: 'Encurtar' }))
}

// O número e o texto ficam em elementos diferentes
const cliques = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === 'P' && element.textContent === text

const row = (text: string) => within(screen.getByText(text).closest('li')!)

describe('Conta', () => {
  it('pede login, entra e abre a tela que foi pedida', async () => {
    const { user, fetchMock } = setup('#/links', { me: unauthorized })
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/me'])

    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Confira o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Digite sua senha.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('/promo')).toBeInTheDocument()
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()
    const body = fetchMock.mock.calls.find(([url]) => url === '/api/auth/login')![1]!.body as string
    expect(JSON.parse(body)).toEqual({ email: 'ana@exemplo.com', password: 'senha-de-teste' })
  })

  it('mostra o erro quando a senha está errada', async () => {
    const { user } = setup('', { me: unauthorized, login: () => json(401, { detail: 'E-mail ou senha incorretos.' }) })
    await user.type(await screen.findByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'errada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com')
  })

  it('cria a conta e mostra quando o e-mail já existe', async () => {
    let taken = true
    const { user } = setup('', {
      me: unauthorized,
      register: () => (taken ? json(409, { detail: 'Já existe uma conta com este e-mail.' }) : json(201, ana)),
    })
    await user.click(await screen.findByRole('tab', { name: 'Criar conta' }))
    await user.type(screen.getByLabelText('Nome'), 'Ana')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'curta')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByText('Use pelo menos 8 caracteres.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Senha'), '-mas-agora-longa')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existe uma conta com este e-mail.')
    taken = false
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('guarda o e-mail ao trocar de aba, mostra a senha e mede a força', async () => {
    const { user } = setup('', { me: unauthorized })
    await user.type(await screen.findByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('tab', { name: 'Criar conta' }))
    expect(screen.getByRole('tab', { name: 'Criar conta' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com')

    const password = screen.getByLabelText('Senha')
    await user.type(password, 'curta')
    expect(screen.getByText('Força: muito curta')).toBeInTheDocument()
    await user.type(password, 'Mas-Longa-123')
    expect(screen.getByText('Força: forte')).toBeInTheDocument()

    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(password).toHaveAttribute('type', 'text')
  })

  it('sai da conta', async () => {
    const { user } = setup('')
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('volta ao login quando a sessão vence com o painel aberto', async () => {
    setup('#/links', { list: unauthorized })
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })
})

describe('Menu', () => {
  it('abre no dashboard e navega até os links e um link', async () => {
    const { user } = setup('')
    const menu = within(await screen.findByRole('navigation', { name: 'Principal' }))
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(menu.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    await user.click(menu.getByRole('link', { name: 'Links' }))
    expect(await screen.findByRole('heading', { name: 'Links' })).toBeInTheDocument()
    await user.click(await screen.findByText('exemplo.com'))
    expect(await screen.findByRole('heading', { name: '/promo' })).toBeInTheDocument()
    expect(menu.getByRole('link', { name: 'Links' })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['', { page: 'dashboard' }],
    ['#/outra', { page: 'dashboard' }],
    ['#/links', { page: 'links', creating: false }],
    ['#/links/', { page: 'links', creating: false }],
    ['#/novo', { page: 'links', creating: true }],
    ['#/links/novo', { page: 'link', code: 'novo' }],
    ['#/links/a_b-1', { page: 'link', code: 'a_b-1' }],
  ])('entende o endereço "%s"', (hash, route) => expect(parseRoute(hash)).toEqual(route))
})

describe('Dashboard', () => {
  it('mostra os totais, os links mais acessados e os aparelhos', async () => {
    setup('')
    expect(await screen.findByText('3 de 4')).toBeInTheDocument()
    expect(row('/promo').getByText('80%')).toBeInTheDocument()
    expect(row('Demais').getByText('2')).toBeInTheDocument()
    expect(row('Celular').getByText('90%')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '/promo' })).toHaveAttribute('href', '#/links/promo')
  })

  it('percorre os dias pelo teclado', async () => {
    const { user } = setup('')
    const chart = await screen.findByRole('group', { name: /Gráfico de acessos por dia/ })
    await user.click(chart)
    await user.keyboard('{End}')
    expect(within(chart).getByText('7 acessos')).toBeInTheDocument()
    await user.keyboard('{Home}')
    expect(within(chart).getByText('3 acessos')).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(within(chart).getByText('0 acessos')).toBeInTheDocument()
  })

  it('busca outro período no fuso do navegador', async () => {
    const { user, fetchMock } = setup('')
    await user.click(await screen.findByRole('button', { name: '7 dias' }))
    const url = new URL(fetchMock.mock.calls.at(-1)![0], 'http://localhost')
    expect(url.searchParams.get('days')).toBe('7')
    expect(url.searchParams.get('tz')).toBeTruthy()
  })

  it.each([
    [{ ...overview, ...noClicks, total: 0, last_access: null }, /Nenhum acesso ainda/],
    [{ ...overview, ...noClicks }, /Nenhum acesso neste período/],
  ])('explica quando não há acessos', async (body, message) => {
    setup('', { overview: () => json(200, body) })
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('deixa tentar de novo quando a busca falha', async () => {
    let ok = false
    const { user } = setup('', { overview: () => (ok ? json(200, overview) : json(404, { detail: 'Falhou' })) })
    expect(await screen.findByText('Falhou')).toBeInTheDocument()
    ok = true
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('3 de 4')).toBeInTheDocument()
  })
})

describe('Comparação, horários e avisos', () => {
  it('compara com o período anterior', async () => {
    setup('')
    expect(await screen.findByText('+25%')).toBeInTheDocument()
    expect(screen.getByText(/em relação aos 3 dias anteriores/)).toBeInTheDocument()
  })

  it('busca um período com datas escolhidas e exporta o mesmo período', async () => {
    const { user, fetchMock } = setup('')
    await user.click(await screen.findByRole('button', { name: 'Personalizado' }))
    const form = within(screen.getByRole('form', { name: 'Período personalizado' }))
    fireEvent.change(form.getByLabelText('De'), { target: { value: '2026-03-01' } })
    fireEvent.change(form.getByLabelText('Até'), { target: { value: '2026-03-15' } })
    await user.click(form.getByRole('button', { name: 'Aplicar' }))

    const url = new URL(fetchMock.mock.calls.at(-1)![0], 'http://localhost')
    expect([url.searchParams.get('start'), url.searchParams.get('end'), url.searchParams.get('days')]).toEqual([
      '2026-03-01',
      '2026-03-15',
      null,
    ])
    expect(screen.getByRole('button', { name: '01/03 a 15/03' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '30 dias' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('link', { name: 'Exportar' }).getAttribute('href')).toContain('start=2026-03-01')
  })

  it('não aceita a data final antes da inicial', async () => {
    const { user } = setup('')
    await user.click(await screen.findByRole('button', { name: 'Personalizado' }))
    const form = within(screen.getByRole('form', { name: 'Período personalizado' }))
    fireEvent.change(form.getByLabelText('De'), { target: { value: '2026-03-15' } })
    fireEvent.change(form.getByLabelText('Até'), { target: { value: '2026-03-01' } })
    await user.click(form.getByRole('button', { name: 'Aplicar' }))
    expect(form.getByRole('alert')).toHaveTextContent('A data inicial precisa vir antes da final.')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('form', { name: 'Período personalizado' })).not.toBeInTheDocument()
  })

  it('não inventa percentual quando não havia acessos antes', async () => {
    setup('', { overview: () => json(200, { ...overview, previous_total: 0 }) })
    expect(await screen.findByText('Sem acessos nos 3 dias anteriores')).toBeInTheDocument()
  })

  it('mostra o horário de pico e o resumo por dia', async () => {
    setup('')
    expect(await screen.findByText('sexta, das 14h às 15h: 7 acessos')).toBeInTheDocument()
    expect(screen.getByText('3,3 por dia')).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /segunda/ })
    expect(within(row).getAllByRole('cell')[9]).toHaveTextContent('3')
  })

  it('ordena pelos mais acessados', async () => {
    const { user } = setup('#/links')
    const codes = () => screen.getAllByRole('listitem').map((item) => /\/(promo|antigo)/.exec(item.textContent!)?.[1])
    await screen.findByText('/promo')
    expect(codes().filter(Boolean)).toEqual(['promo', 'antigo'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar' }), 'Mais acessados')
    expect(codes().filter(Boolean)).toEqual(['antigo', 'promo'])
  })

  it('confirma as ações com um aviso', async () => {
    const { user } = setup('#/links', { patch: () => json(200, { ...promo, is_active: false, status: 'paused' }) })
    await user.click(await screen.findByRole('button', { name: 'Pausar promo' }))
    expect(await screen.findByText('/promo foi pausado')).toBeInTheDocument()
  })
})

describe('Região, origem e campanha', () => {
  const panel = async (title: string) =>
    within((await screen.findByRole('heading', { name: title })).closest('section')!)

  it('alterna entre estados, cidades e países', async () => {
    const { user } = setup('#/links/promo')
    const places = await panel('De onde acessam')
    expect(places.getByText('Bahia, Brasil')).toBeInTheDocument()
    expect(places.getByText('Brasil (estado não identificado)')).toBeInTheDocument()
    expect(places.getByText('Não identificada')).toBeInTheDocument()
    expect(places.getByText('Não identificada').parentElement!.querySelector('.fi')).toBeNull()
    await user.click(places.getByRole('button', { name: 'Cidades' }))
    expect(places.getByText('Salvador, Bahia, Brasil')).toBeInTheDocument()
    await user.click(places.getByRole('button', { name: 'Países' }))
    expect(places.getByText('Brasil')).toBeInTheDocument()
    // Bandeira em SVG, não emoji
    expect(places.getByText('Brasil').parentElement!.querySelector('.fi.fi-br')).toBeInTheDocument()
    expect(places.getByRole('link', { name: /DB-IP/ })).toHaveAttribute('href', 'https://db-ip.com')
  })

  it('explica quando nenhum acesso tem região', async () => {
    setup('', { overview: () => json(200, { ...overview, countries: [{ country: null, clicks: 10 }] }) })
    const places = await panel('De onde acessam')
    expect(places.getByText(/Nenhum acesso deste período tem região/)).toBeInTheDocument()
    expect(places.queryByRole('button', { name: 'Cidades' })).not.toBeInTheDocument()
  })

  it('mostra as origens e só mostra campanhas quando existem', async () => {
    setup('')
    const sources = await panel('Origem dos acessos')
    for (const name of ['Instagram', 'Direto ou não identificado', 'blog.exemplo.com']) {
      expect(sources.getByText(name)).toBeInTheDocument()
    }
    expect(screen.queryByRole('heading', { name: 'Campanhas' })).not.toBeInTheDocument()
  })

  it('mostra as campanhas', async () => {
    const campaigns = [
      { campaign: 'natal', clicks: 7 },
      { campaign: null, clicks: 3 },
    ]
    setup('', { overview: () => json(200, { ...overview, campaigns }) })
    const list = await panel('Campanhas')
    expect(list.getByText('natal')).toBeInTheDocument()
    expect(list.getByText('Sem campanha')).toBeInTheDocument()
  })

  it('monta o link de campanha', async () => {
    const { user } = setup('#/links/promo')
    await user.click(await screen.findByRole('button', { name: 'Campanha' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Link de campanha' }))
    expect(dialog.queryByRole('button', { name: 'Copiar' })).not.toBeInTheDocument()
    await user.type(dialog.getByLabelText('Origem'), 'instagram')
    await user.type(dialog.getByLabelText(/^Campanha/), 'natal & ano novo')
    expect(
      dialog.getByText('127.0.0.1:8000/promo?utm_source=instagram&utm_campaign=natal+%26+ano+novo'),
    ).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: 'Copiar' })).toBeInTheDocument()
  })

  it('exporta o período e o link que estão na tela', async () => {
    const { user } = setup('#/links/promo')
    await user.click(await screen.findByRole('button', { name: '90 dias' }))
    const url = new URL(screen.getByRole('link', { name: 'Exportar' }).getAttribute('href')!, 'http://localhost')
    expect(url.pathname).toBe('/api/clicks.csv')
    expect([url.searchParams.get('days'), url.searchParams.get('code')]).toEqual(['90', 'promo'])
  })
})

describe('Links', () => {
  it('lista os links cadastrados, busca e filtra', async () => {
    const { user } = setup('#/links')
    expect(await screen.findByText('/promo')).toBeInTheDocument()
    expect(row('/promo').getByText(cliques('2 de 5'))).toBeInTheDocument()
    expect(row('/antigo').getByText('Expirado')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Expirados/ }))
    expect(screen.queryByText('/promo')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Todos/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Buscar links' }), 'EXEMPLO')
    expect(screen.getByText('/promo')).toBeInTheDocument()
    expect(screen.queryByText('/antigo')).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Buscar links' }), 'xyz')
    expect(screen.getByText(/Nenhum link encontrado/)).toBeInTheDocument()
  })

  it('abre os dados ao clicar na linha, mas não ao usar uma ação', async () => {
    const { user } = setup('#/links')
    await user.click(await screen.findByRole('button', { name: 'Pausar promo' }))
    expect(window.location.hash).toBe('#/links')
    await user.click(screen.getByText('velho.com'))
    expect(window.location.hash).toBe('#/links/antigo')
  })

  it('conta os links por status', async () => {
    setup('#/links')
    const status = within(await screen.findByRole('group', { name: 'Filtrar por status' }))
    expect(status.getByRole('button', { name: 'Todos: 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(status.getByRole('button', { name: 'Ativos: 1' })).toBeInTheDocument()
    expect(status.getByRole('button', { name: 'Pausados: 0' })).toBeInTheDocument()
    expect(status.getByRole('button', { name: 'Expirados: 1' })).toBeInTheDocument()
  })

  it('cria um link e atualiza a lista', async () => {
    let all: LinkDetails[] = []
    const { user, fetchMock } = setup('#/links', {
      list: () => json(200, all),
      post: () => {
        all = [promo]
        return json(201, promo)
      },
    })
    expect(await screen.findByText(/Nenhum link cadastrado/)).toBeInTheDocument()
    await submit(user)
    expect(await screen.findByRole('status', { name: 'Link criado' })).toHaveTextContent('127.0.0.1:8000/promo')
    expect(await screen.findByText(cliques('2 de 5'))).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({ original_url: 'https://exemplo.com' })
  })

  it('valida antes de chamar a API', async () => {
    const { user, fetchMock } = setup('#/links')
    await submit(user, '')
    expect(await screen.findByText('Cole a URL que você quer encurtar.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('abre as opções e mostra o erro quando o alias já existe', async () => {
    const { user } = setup('#/links', { post: () => json(409, { detail: 'Código já está em uso' }) })
    await submit(user)
    expect(await screen.findByText('Esse final já está em uso. Tente outro.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Opções' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('mostra cada erro 422 no campo certo', async () => {
    const detail = [
      { loc: ['body', 'custom_alias'], type: 'value_error', msg: 'Value error, Esse nome é reservado. Escolha outro.' },
      { loc: ['body', 'max_clicks'], type: 'greater_than', msg: 'Input should be greater than 0' },
    ]
    const { user } = setup('#/links', { post: () => json(422, { detail }) })
    await submit(user)
    expect(await screen.findByText('Esse nome é reservado. Escolha outro.')).toBeInTheDocument()
    expect(screen.getByText('Confira o limite de cliques.')).toBeInTheDocument()
  })

  it('avisa quando a API está fora do ar', async () => {
    const { user } = setup('#/links', { post: () => Promise.reject(new TypeError('Failed to fetch')) })
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível falar com o servidor')
  })
})

describe('Acessos de um link', () => {
  it('mostra os dados só daquele link', async () => {
    const { fetchMock } = setup('#/links/promo')
    expect(await screen.findByText('Ativo')).toBeInTheDocument()
    expect(await screen.findByText('Celular')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url.startsWith('/api/links/promo/stats?'))).toBe(true)
  })

  it('avisa quando o link não existe', async () => {
    setup('#/links/nada', { link: notFound, stats: notFound })
    expect(await screen.findByText(/Este link não existe/)).toBeInTheDocument()
  })
})

describe('Gestão de um link', () => {
  type Fetch = ReturnType<typeof setup>['fetchMock']
  const sent = (fetchMock: Fetch, method: string) => fetchMock.mock.calls.filter(([, init]) => init?.method === method)
  const bodies = (fetchMock: Fetch) => sent(fetchMock, 'PATCH').map(([, init]) => JSON.parse(init!.body as string))

  it('edita e envia só o que mudou', async () => {
    const { user, fetchMock } = setup('#/links')
    await user.click(await screen.findByRole('button', { name: 'Editar promo' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Editar /promo' }))
    const url = dialog.getByLabelText('URL original')
    expect(url).toHaveValue('https://exemplo.com/')
    await user.clear(url)
    await user.type(url, 'novo.com')
    await user.clear(dialog.getByLabelText('Limite de cliques'))
    await user.click(dialog.getByRole('button', { name: 'Salvar' }))

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent(fetchMock, 'PATCH')[0]![0]).toBe('/api/links/promo')
    expect(bodies(fetchMock)).toEqual([{ original_url: 'https://novo.com', max_clicks: null }])
  })

  it('adiciona uma regra de destino por sistema', async () => {
    const { user, fetchMock } = setup('#/links')
    await user.click(await screen.findByRole('button', { name: 'Editar promo' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Editar /promo' }))
    await user.click(dialog.getByRole('button', { name: 'Adicionar regra' }))
    await user.selectOptions(dialog.getByLabelText('Valor da regra 1'), 'ios')
    await user.type(dialog.getByLabelText('Destino da regra 1'), 'apps.apple.com/app')
    await user.click(dialog.getByRole('button', { name: 'Salvar' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bodies(fetchMock)).toEqual([{ rules: [{ kind: 'os', value: 'ios', url: 'https://apps.apple.com/app', weight: 0 }] }])
  })

  it('mantém a janela aberta e mostra o erro da API no campo', async () => {
    const detail = [{ loc: ['body', 'max_clicks'], type: 'greater_than', msg: 'x' }]
    const { user } = setup('#/links', { patch: () => json(422, { detail }) })
    await user.click(await screen.findByRole('button', { name: 'Editar promo' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Confira o limite de cliques.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('pausa e reativa', async () => {
    let current = promo
    const { user, fetchMock } = setup('#/links', {
      list: () => json(200, [current]),
      patch: () => {
        const active = !current.is_active
        current = { ...current, is_active: active, status: active ? 'active' : 'paused' }
        return json(200, current)
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Pausar promo' }))
    expect(await screen.findByText('Pausado')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reativar promo' }))
    expect(await screen.findByText('Ativo')).toBeInTheDocument()
    expect(bodies(fetchMock)).toEqual([{ is_active: false }, { is_active: true }])
  })

  it('só exclui depois de confirmar', async () => {
    let all = [promo, old]
    const { user, fetchMock } = setup('#/links', {
      list: () => json(200, all),
      delete: () => {
        all = [old]
        return new Response(null, { status: 204 })
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Excluir promo' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(sent(fetchMock, 'DELETE')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Excluir promo' }))
    await user.click(screen.getByRole('button', { name: 'Excluir link' }))
    await vi.waitFor(() => expect(screen.queryByText('/promo')).not.toBeInTheDocument())
    expect(screen.getByText('/antigo')).toBeInTheDocument()
  })

  it('volta para a lista ao excluir pela página do link', async () => {
    const { user } = setup('#/links/promo')
    await user.click(await screen.findByRole('button', { name: 'Excluir' }))
    await user.click(screen.getByRole('button', { name: 'Excluir link' }))
    expect(await screen.findByRole('heading', { name: 'Links' })).toBeInTheDocument()
  })
})

describe('axisStep', () => {
  it.each([
    [0, 1],
    [1, 1],
    [3, 2],
    [7, 5],
    [12, 10],
    [41, 30],
    [999, 500],
  ])('para o máximo %i usa passos de %i', (max, step) => {
    expect(axisStep(max)).toBe(step)
  })
})

describe('Senha e confirmação do e-mail', () => {
  it('pede o link para criar uma nova senha', async () => {
    const { user, fetchMock } = setup('#/', { me: unauthorized })
    await user.click(await screen.findByRole('button', { name: 'Esqueci a senha' }))
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByText(/enviamos um link para criar uma nova senha/)).toBeInTheDocument()
    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/forgot-password')!
    expect(JSON.parse(init!.body as string)).toEqual({ email: 'ana@exemplo.com' })

    await user.click(screen.getByRole('button', { name: 'Voltar para entrar' }))
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('cria a nova senha pelo link e entra', async () => {
    const { user, fetchMock } = setup('#/nova-senha/token-de-teste-1234567890', { me: unauthorized })
    await user.type(await screen.findByLabelText('Nova senha'), 'nova-senha-123')
    await user.type(screen.getByLabelText('Repita a senha'), 'outra-coisa')
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }))
    expect(await screen.findByText('As senhas não são iguais.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Repita a senha'))
    await user.type(screen.getByLabelText('Repita a senha'), 'nova-senha-123')
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }))
    expect(await screen.findByRole('complementary')).toBeInTheDocument()
    expect(window.location.hash).toBe('#/')
    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/reset-password')!
    expect(JSON.parse(init!.body as string)).toEqual({ token: 'token-de-teste-1234567890', password: 'nova-senha-123' })
  })

  it('mostra o erro de um link vencido', async () => {
    setup('#/nova-senha/token-de-teste-1234567890', {
      'reset-password': () => json(400, { detail: 'Este link é inválido ou já expirou. Peça um novo.' }),
    })
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Nova senha'), 'nova-senha-123')
    await user.type(screen.getByLabelText('Repita a senha'), 'nova-senha-123')
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Este link é inválido ou já expirou')
  })

  it('confirma o e-mail ao abrir o link, uma única vez', async () => {
    const { fetchMock } = setup('#/verificar-email/token-de-teste-1234567890')
    expect(await screen.findByRole('heading', { name: 'E-mail confirmado' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/verify-email')).toHaveLength(1)
  })

  it('avisa no painel enquanto o e-mail não foi confirmado e reenvia o link', async () => {
    const { user, fetchMock } = setup('#/', { me: () => json(200, { ...ana, email_verified: false }) })
    expect(await screen.findByText(/Confirme seu e-mail/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reenviar link' }))
    expect(await screen.findByText(/Link enviado/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/resend-verification')).toBe(true)
  })

  it('não avisa quem já confirmou', async () => {
    setup('#/')
    expect(await screen.findByRole('complementary')).toBeInTheDocument()
    expect(screen.queryByText(/Confirme seu e-mail/)).not.toBeInTheDocument()
  })
})

describe('Espaços', () => {
  const spaces = [
    { id: 1, name: 'Ana', role: 'owner', members: 1, links: 2 },
    { id: 7, name: 'Loja', role: 'owner', members: 3, links: 5 },
  ]

  it('troca de espaço e envia o escolhido em todas as chamadas', async () => {
    localStorage.clear()
    const { user, fetchMock } = setup('#/links', { workspaces: () => json(200, spaces) })
    await user.click(await screen.findByRole('button', { name: /Espaço\s*Ana/ }))
    await user.click(screen.getByRole('menuitemradio', { name: /Loja/ }))

    expect(await screen.findByRole('button', { name: /Espaço\s*Loja/ })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/')
    expect(localStorage.getItem('workspace')).toBe('7')
    const last = fetchMock.mock.calls.at(-1)!
    expect((last[1]?.headers as Record<string, string>)['X-Workspace-Id']).toBe('7')
    localStorage.clear()
  })

  it('volta ao primeiro espaço se o guardado não existe mais', async () => {
    localStorage.setItem('workspace', '99')
    setup('#/', { workspaces: () => json(200, spaces) })
    expect(await screen.findByRole('button', { name: /Espaço\s*Ana/ })).toBeInTheDocument()
    await vi.waitFor(() => expect(localStorage.getItem('workspace')).toBeNull())
  })
})

describe('Equipe e papéis', () => {
  const viewerSpace = () => json(200, [{ id: 1, name: 'Loja', role: 'viewer', members: 2, links: 2 }])

  it('esconde criar, editar e excluir de quem só pode ver', async () => {
    setup('#/links', { workspaces: viewerSpace })
    expect((await screen.findAllByText(/promo/)).length).toBeGreaterThan(0)
    await screen.findByRole('button', { name: /Espaço\s*Loja/ })
    expect(screen.queryByRole('link', { name: 'Novo link' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar promo/ })).not.toBeInTheDocument()
  })

  it('convida uma pessoa pelo e-mail', async () => {
    const calls: { url: string; body: unknown }[] = []
    const { user } = setup('#/equipe', {
      team: (url, init) => {
        if (init?.method === 'POST') {
          calls.push({ url: url!, body: JSON.parse(init.body as string) })
          return json(201, { id: 3, email: 'bia@exemplo.com', role: 'viewer', expires_at: '2026-12-20T00:00:00Z' })
        }
        return json(200, { members: [{ user_id: 1, name: 'Ana', email: 'ana@exemplo.com', role: 'owner' }], invites: [] })
      },
    })
    await user.type(await screen.findByLabelText('E-mail'), 'bia@exemplo.com')
    await user.selectOptions(screen.getByLabelText('Papel'), 'viewer')
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }))
    expect(await screen.findByText('Convite enviado para bia@exemplo.com.')).toBeInTheDocument()
    expect(calls).toEqual([{ url: '/api/workspaces/1/invites', body: { email: 'bia@exemplo.com', role: 'viewer' } }])
  })

  it('aceita um convite e entra no espaço', async () => {
    localStorage.clear()
    const { user } = setup('#/convite/token-de-teste-1234567890', {
      workspaces: () =>
        json(200, [
          { id: 1, name: 'Ana', role: 'owner', members: 1, links: 2 },
          { id: 9, name: 'Loja', role: 'editor', members: 2, links: 0 },
        ]),
      team: (url) =>
        url === '/api/invites/accept'
          ? json(200, { id: 9, name: 'Loja', role: 'editor', members: 2, links: 0 })
          : json(200, { workspace: 'Loja', invited_by: 'Bia', email: 'ana@exemplo.com', role: 'editor' }),
    })
    expect(await screen.findByRole('heading', { name: 'Convite para Loja' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Aceitar convite' }))
    await vi.waitFor(() => expect(localStorage.getItem('workspace')).toBe('9'))
    expect(window.location.hash).toBe('#/')
    localStorage.clear()
  })

  it('guarda o convite para depois de entrar', async () => {
    const { user } = setup('#/convite/token-de-teste-1234567890', {
      me: unauthorized,
      team: () => json(200, { workspace: 'Loja', invited_by: 'Bia', email: 'ana@exemplo.com', role: 'editor' }),
    })
    await user.click(await screen.findByRole('button', { name: 'Entrar ou criar conta' }))
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(sessionStorage.getItem('pending-invite')).toBe('token-de-teste-1234567890')
    sessionStorage.clear()
  })
})

describe('Atividade', () => {
  it('descreve o que cada pessoa fez', async () => {
    const { describe: phrase } = await import('../components/ActivityList')
    const item = { id: 1, user_name: 'Ana', link_code: 'promo', created_at: '2026-12-01T00:00:00Z' }
    expect(phrase({ ...item, action: 'link.paused', data: {} })).toBe('pausou /promo')
    expect(phrase({ ...item, action: 'link.updated', data: { original_url: 'x', max_clicks: 3 } })).toBe(
      'mudou destino, limite de acessos de /promo',
    )
    expect(phrase({ ...item, action: 'member.invited', link_code: null, data: { email: 'bia@x.com', role: 'viewer' } })).toBe(
      'convidou bia@x.com como leitor',
    )
  })

  it('mostra a atividade do espaço com quem fez', async () => {
    setup('#/atividade')
    expect(await screen.findByRole('heading', { name: 'Atividade' })).toBeInTheDocument()
    expect(await screen.findByText('Nenhuma atividade ainda')).toBeInTheDocument()
  })
})

describe('Integrações', () => {
  it('cria uma chave de API e mostra o valor uma única vez', async () => {
    const { user } = setup('#/integracoes', {
      team: (url, init) =>
        init?.method === 'POST'
          ? json(201, { id: 1, name: 'Planilha', prefix: 'us_ab12cd34', role: 'editor', created_by: 'Ana', created_at: '2026-12-01T00:00:00Z', last_used_at: null, token: 'us_ab12cd34_segredo' })
          : json(200, /\/(api-keys|webhooks)$/.test(url!) ? [] : {}),
    })
    await user.type(await screen.findByLabelText('Nome da chave'), 'Planilha')
    await user.click(screen.getByRole('button', { name: 'Criar chave' }))
    expect(await screen.findByText('us_ab12cd34_segredo')).toBeInTheDocument()
    expect(screen.getByText(/não aparece de novo/)).toBeInTheDocument()
  })
})

describe('Webhooks', () => {
  it('adiciona um webhook com os eventos escolhidos e mostra o segredo', async () => {
    const sent: unknown[] = []
    const { user } = setup('#/integracoes', {
      team: (url, init) => {
        if (init?.method === 'POST' && url!.endsWith('/webhooks')) {
          sent.push(JSON.parse(init.body as string))
          return json(201, { id: 1, url: 'https://exemplo.com/hook', events: ['link.created'], active: true, failures: 0, created_at: '2026-12-01T00:00:00Z', secret: 'whsec_abc' })
        }
        return json(200, [])
      },
    })
    await user.type(await screen.findByLabelText('Endereço que recebe'), 'https://exemplo.com/hook')
    await user.click(screen.getByLabelText('Cada acesso'))
    await user.click(screen.getByRole('button', { name: 'Adicionar webhook' }))
    expect(await screen.findByText('whsec_abc')).toBeInTheDocument()
    expect(sent).toEqual([{ url: 'https://exemplo.com/hook', events: ['link.created'] }])
  })

  it('mostra o motivo quando o endereço é recusado', async () => {
    const { user } = setup('#/integracoes', {
      team: (_url, init) =>
        init?.method === 'POST'
          ? json(422, { detail: [{ loc: ['body', 'url'], type: 'value_error', msg: 'Value error, O endereço precisa ser público: a rede interna não é permitida.' }] })
          : json(200, []),
    })
    await user.type(await screen.findByLabelText('Endereço que recebe'), 'http://localhost/x')
    await user.click(screen.getByRole('button', { name: 'Adicionar webhook' }))
    expect(await screen.findByText(/a rede interna não é permitida/)).toBeInTheDocument()
  })
})

describe('Gestão de links', () => {
  const tagged = { ...promo, tags: ['instagram'] }

  it('marca links e pausa todos de uma vez', async () => {
    const bodies: unknown[] = []
    const { user } = setup('#/links', {
      post: () => json(200, { updated: 2 }),
      list: () => json(200, [tagged, old]),
    })
    const fetchSpy = vi.mocked(fetch)
    await user.click(await screen.findByRole('checkbox', { name: 'Marcar promo' }))
    await user.click(screen.getByRole('checkbox', { name: 'Marcar antigo' }))
    expect(screen.getByText('2 marcados')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(await screen.findByText('2 links pausados.')).toBeInTheDocument()
    for (const [url, init] of fetchSpy.mock.calls) if (url === '/api/links/batch') bodies.push(JSON.parse(init!.body as string))
    expect(bodies).toEqual([{ codes: ['promo', 'antigo'], action: 'pause' }])
  })

  it('filtra pela tag e mostra as tags de cada link', async () => {
    const { user } = setup('#/links', { list: () => json(200, [tagged, old]) })
    expect(await screen.findByText('instagram', { selector: 'li' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Filtrar por tag'), 'instagram')
    expect(screen.queryByText('/antigo')).not.toBeInTheDocument()
    expect(screen.getByText('/promo')).toBeInTheDocument()
  })

  it('mostra a lixeira e restaura um link', async () => {
    const { user, fetchMock } = setup('#/links', {
      link: () => json(200, [{ ...old, deleted_at: '2026-12-01T00:00:00Z' }]),
      post: () => json(200, old),
    })
    await user.click(await screen.findByRole('button', { name: 'Lixeira' }))
    expect(await screen.findByRole('heading', { name: 'Lixeira' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Restaurar antigo' }))
    expect(await screen.findByText('/antigo foi restaurado')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/links/antigo/restore')).toBe(true)
  })
})

describe('Analytics', () => {
  it('entende o endereço da comparação', () => {
    expect(parseRoute('#/comparar/promo,antigo')).toEqual({ page: 'compare', codes: ['promo', 'antigo'] })
    expect(parseRoute('#/comparar')).toEqual({ page: 'compare', codes: [] })
  })

  it('compara dois links com legenda e tabela', async () => {
    setup('#/comparar/promo,antigo')
    expect(await screen.findByRole('img', { name: /Acessos por dia de cada link/ })).toBeInTheDocument()
    const legend = within(screen.getByRole('list', { name: 'Legenda' }))
    expect(legend.getByText('/promo')).toBeInTheDocument()
    expect(legend.getByText('3')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('cria um alerta de acessos na página do link', async () => {
    const { user, fetchMock } = setup('#/links/promo')
    await user.click(await screen.findByRole('button', { name: 'Criar alerta' }))
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/links/promo/alerts' && init?.method === 'POST')).toBe(true),
    )
    const [, init] = fetchMock.mock.calls.find(([url, init]) => url === '/api/links/promo/alerts' && init?.method === 'POST')!
    expect(JSON.parse(init!.body as string)).toEqual({ kind: 'clicks_over', threshold: 100, channel: 'email' })
  })
})

describe('Atalhos', () => {
  it('abre o novo link com n e mostra a ajuda com ?', async () => {
    const { user } = setup('#/')
    await screen.findByRole('complementary')
    await user.keyboard('n')
    expect(window.location.hash).toBe('#/novo')
    await user.keyboard('?')
    expect(await screen.findByRole('dialog', { name: 'Atalhos de teclado' })).toBeInTheDocument()
  })

  it('navega com g e l, mas não enquanto se digita', async () => {
    const { user } = setup('#/')
    await screen.findByRole('complementary')
    await user.keyboard('gl')
    expect(window.location.hash).toBe('#/links')
    await user.type(await screen.findByLabelText('Buscar links'), 'gd')
    expect(window.location.hash).toBe('#/links')
  })
})
