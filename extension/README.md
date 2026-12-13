# Extensão do URL Shortener

Encurta a aba atual com um clique (ou `Alt+Shift+S`) e copia o link. Funciona no Chrome, no Edge e em outros
navegadores baseados no Chromium.

## Instalar

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha esta pasta (`extension/`).
3. Nas opções da extensão, informe o endereço do encurtador e uma chave de API, criada em **Integrações**, no painel.

A extensão só pede acesso ao endereço do seu encurtador, no momento em que você salva as opções. A chave fica em
`chrome.storage.local`, só neste navegador.
