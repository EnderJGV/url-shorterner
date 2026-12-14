import { expect, test, type Page } from '@playwright/test'

const API = 'http://127.0.0.1:8011'
const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

async function signUp(page: Page) {
  const email = `e2e-${unique()}@example.com`
  await page.goto('/')
  await page.getByRole('tab', { name: 'Criar conta' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Ana E2E')
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill('senha-de-teste-e2e')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  return email
}

test('cria a conta, encurta, acessa, edita, pausa e vê os acessos', async ({ page, request }, info) => {
  await signUp(page)
  await page.screenshot({ path: info.outputPath('1-dashboard-vazio.png'), fullPage: true })

  const code = `e2e${unique()}`.slice(0, 20)
  await page.goto('/#/novo')
  await page.getByLabel('URL original').fill('example.com/pagina-de-teste')
  await page.getByRole('button', { name: 'Opções' }).click()
  await page.getByLabel('Final do link').fill(code)
  await page.getByLabel('Tags').fill('natal, e2e')
  await page.screenshot({ path: info.outputPath('2-formulario.png'), fullPage: true })
  await page.getByRole('button', { name: 'Encurtar' }).click()
  await expect(page.getByText(`/${code}`).first()).toBeVisible()

  // O link curto redireciona e conta o acesso
  const visit = await request.get(`${API}/${code}`, { maxRedirects: 0 })
  expect(visit.status()).toBe(307)
  expect(visit.headers().location).toBe('https://example.com/pagina-de-teste')

  // A lista fica em cache ao navegar pelo hash: recarrega para buscar o acesso novo
  await page.goto('/#/links')
  await page.reload()
  const row = page.getByRole('listitem').filter({ hasText: `/${code}` })
  await expect(row.getByText('natal')).toBeVisible()
  await expect(row.getByText('1 clique')).toBeVisible()
  await page.screenshot({ path: info.outputPath('3-lista.png'), fullPage: true })

  await row.getByRole('button', { name: `Editar ${code}` }).click()
  const dialog = page.getByRole('dialog', { name: `Editar /${code}` })
  await dialog.getByLabel('URL original').fill('https://example.com/nova')
  await page.screenshot({ path: info.outputPath('4-editar.png'), fullPage: true })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
  expect((await request.get(`${API}/${code}`, { maxRedirects: 0 })).headers().location).toBe('https://example.com/nova')

  await row.getByRole('button', { name: `Pausar ${code}` }).click()
  await expect(row.getByText('Pausado')).toBeVisible()
  expect((await request.get(`${API}/${code}`, { maxRedirects: 0 })).status()).toBe(410)

  await row.getByRole('link', { name: `/${code}` }).click()
  await expect(page.getByRole('heading', { name: `/${code}` })).toBeVisible()
  await expect(page.getByText('Histórico')).toBeVisible()
  await page.screenshot({ path: info.outputPath('5-pagina-do-link.png'), fullPage: true })

  await page.goto('/#/')
  await expect(page.getByText('Acessos no período')).toBeVisible()
  await page.screenshot({ path: info.outputPath('6-dashboard.png'), fullPage: true })
})

test('espaços, equipe e integrações abrem sem erros', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await signUp(page)
  for (const [hash, heading, file] of [
    ['#/equipe', 'Equipe', '7-equipe'],
    ['#/atividade', 'Atividade', '8-atividade'],
    ['#/integracoes', 'Integrações', '9-integracoes'],
    ['#/comparar', 'Comparar links', '10-comparar'],
  ] as const) {
    await page.goto(`/${hash}`)
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${file}.png`), fullPage: true })
  }
  expect(errors).toEqual([])
})
