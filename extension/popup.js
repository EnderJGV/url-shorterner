import { api, getConfig, shortUrl } from './common.js'

const $ = (id) => document.getElementById(id)
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
const pageUrl = tab?.url ?? ''
$('page').textContent = pageUrl

if (!/^https?:\/\//.test(pageUrl)) {
  $('form').hidden = true
  $('error').textContent = 'Só dá para encurtar páginas http ou https.'
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault()
  $('error').textContent = ''
  $('submit').disabled = true
  try {
    const alias = $('alias').value.trim()
    const link = await api('/api/links', {
      method: 'POST',
      body: JSON.stringify({ original_url: pageUrl, ...(alias && { custom_alias: alias }) }),
    })
    const { url } = await getConfig()
    const short = shortUrl(url, link)
    $('short').textContent = short
    $('form').hidden = true
    $('result').hidden = false
    await navigator.clipboard.writeText(short)
    $('copy').onclick = () => navigator.clipboard.writeText(short)
    // O painel fica no mesmo domínio da API, como no deploy padrão
    $('open').onclick = () => chrome.tabs.create({ url: `${url}/#/links/${link.code}` })
  } catch (error) {
    $('error').textContent = error.message
  } finally {
    $('submit').disabled = false
  }
})
