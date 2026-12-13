import { api, getConfig } from './common.js'

const $ = (id) => document.getElementById(id)
const config = await getConfig()
$('url').value = config.url
$('key').value = config.key

$('form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const url = $('url').value.trim().replace(/\/+$/, '')
  const origin = `${new URL(url).origin}/*`
  $('status').className = ''
  $('status').textContent = 'Testando…'
  // Permissão só para o endereço do seu encurtador, pedida na hora
  const granted = await chrome.permissions.request({ origins: [origin] })
  if (!granted) {
    $('status').className = 'error'
    $('status').textContent = 'Sem a permissão, a extensão não consegue falar com o encurtador.'
    return
  }
  await chrome.storage.local.set({ url, key: $('key').value.trim() })
  try {
    const links = await api('/api/links')
    $('status').textContent = `Tudo certo: ${links.length} links neste espaço.`
  } catch (error) {
    $('status').className = 'error'
    $('status').textContent = error.message
  }
})
