import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { createQueryClient } from '../queryClient'

const link = {
  code: 'promo',
  original_url: 'https://exemplo.com/',
  expires_at: null,
  max_clicks: 5,
  is_active: true,
}
const details = { ...link, created_at: '2026-01-01T00:00:00Z', clicks: 2, status: 'active' }

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

function setup(post: () => Response | Promise<Response>, get = () => json(200, details)) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'POST' ? post() : get()))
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
  await user.type(screen.getByLabelText('URL original'), url)
  await user.click(screen.getByRole('button', { name: 'Encurtar' }))
}

describe('App', () => {
  it('cria um link, mostra o resultado e salva na lista', async () => {
    const { user, fetchMock } = setup(() => json(201, link))
    await submit(user)

    expect(await screen.findByRole('status', { name: 'Link criado' })).toHaveTextContent('127.0.0.1:8000/promo')
    expect(await screen.findByText('2 de 5 cliques')).toBeInTheDocument()
    expect(screen.getByText('Ativo')).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ original_url: 'https://exemplo.com' })
    expect(localStorage.getItem('saved-links')).toContain('promo')
  })

  it('valida antes de chamar a API', async () => {
    const { user, fetchMock } = setup(() => json(201, link))
    await user.click(screen.getByRole('button', { name: 'Encurtar' }))
    expect(await screen.findByText('Cole a URL que você quer encurtar.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('abre as opções e mostra o erro quando o alias já existe', async () => {
    const { user } = setup(() => json(409, { detail: 'Código já está em uso' }))
    await submit(user)
    expect(await screen.findByText('Esse final já está em uso. Tente outro.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Opções' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('mostra cada erro 422 no campo certo', async () => {
    const detail = [
      { loc: ['body', 'custom_alias'], type: 'value_error', msg: 'Value error, Esse nome é reservado. Escolha outro.' },
      { loc: ['body', 'max_clicks'], type: 'greater_than', msg: 'Input should be greater than 0' },
    ]
    const { user } = setup(() => json(422, { detail }))
    await submit(user)
    expect(await screen.findByText('Esse nome é reservado. Escolha outro.')).toBeInTheDocument()
    expect(screen.getByText('Confira o limite de cliques.')).toBeInTheDocument()
  })

  it('avisa quando a API está fora do ar', async () => {
    const { user } = setup(() => Promise.reject(new TypeError('Failed to fetch')))
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível falar com o servidor')
  })

  it('carrega a lista salva, indica links apagados e remove', async () => {
    localStorage.setItem('saved-links', JSON.stringify([{ code: 'promo', original_url: 'https://exemplo.com/' }]))
    const { user } = setup(
      () => json(201, link),
      () => json(404, { detail: 'Link não encontrado' }),
    )
    expect(await screen.findByText('Não existe mais')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Remover promo/ }))
    expect(screen.queryByText('/promo')).not.toBeInTheDocument()
    expect(localStorage.getItem('saved-links')).toBe('[]')
  })
})
