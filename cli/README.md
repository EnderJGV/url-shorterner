# shorten: CLI do URL Shortener

Encurte links pelo terminal usando uma chave de API (crie em **Integrações**, no painel).

```bash
uv tool install ./cli          # ou: pipx install ./cli
shorten config --url https://encurta.exemplo.com --key us_ab12cd34_...

shorten exemplo.com/uma-pagina-longa                  # imprime o link curto
shorten https://exemplo.com --alias promo --tag natal --max-clicks 100 --expires 2026-12-31
shorten list                                          # links, acessos e status
shorten list --tag natal
shorten stats promo --days 7
```

A configuração fica em `~/.config/shorten.toml`, legível só pela sua conta. Em scripts e no CI, use as variáveis
`SHORTEN_URL` e `SHORTEN_API_KEY`.
