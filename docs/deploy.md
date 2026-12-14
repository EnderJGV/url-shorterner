# Publicar numa VPS

O `docker-compose.prod.yml` sobe tudo em um servidor:

| Serviço | O que faz |
|---|---|
| `web` | [Caddy](https://caddyserver.com/) com a interface já compilada. Emite e renova o certificado HTTPS e encaminha a API e os links curtos |
| `api` | A API, que aplica as migrações ao iniciar |
| `db` | PostgreSQL 16, acessível só pela rede interna |
| `worker` | Entrega os webhooks, apaga dados vencidos e pausa links com destino perigoso |
| `backup` | Uma cópia do banco por dia em `backups/`, apagando as antigas |

Interface, API e links curtos ficam no mesmo domínio, então não é preciso configurar `CORS_ORIGINS`.

## 1. Prepare o servidor

- Uma VPS com Linux e pelo menos 1 GB de RAM, com [Docker](https://docs.docker.com/engine/install/) instalado.
- Um domínio, como `encurta.exemplo.com`, com um registro `A` (e `AAAA`, se houver IPv6) apontando para o IP da VPS.
- As portas 80 e 443 abertas no firewall. O Caddy usa a 80 para obter o certificado.

## 2. Baixe o projeto e crie o `.env`

```bash
git clone https://github.com/EnderJGV/url-shorterner.git
cd url-shorterner
cp .env.example .env
```

No `.env`, mude pelo menos:

```dotenv
DB_PASSWORD=uma-senha-longa-e-aleatoria   # openssl rand -base64 32
SITE_ADDRESS=encurta.exemplo.com
ALLOW_SIGNUP=true                         # mude para false depois de criar as contas

# E-mail, para a confirmação de conta e a recuperação de senha
SMTP_HOST=smtp.seu-provedor.com
SMTP_PORT=587
SMTP_TLS=starttls
SMTP_USER=usuario
SMTP_PASSWORD=senha
SMTP_FROM=URL Shortener <nao-responda@exemplo.com>
```

Qualquer provedor com SMTP serve: Resend, Brevo, Amazon SES, Mailgun ou o próprio Gmail, com uma senha de app. Para os
e-mails não caírem no spam, configure no DNS do domínio do remetente os registros SPF e DKIM que o provedor indicar.
Sem `SMTP_HOST`, nenhum e-mail é enviado: eles só aparecem em `docker compose -f docker-compose.prod.yml logs api`.

`COOKIE_SECURE`, `DB_HOST` e `LOCAL_ACCESS_IP` já são ajustados pelo compose de produção. `APP_URL`, usado nos links dos
e-mails, vem de `SITE_ADDRESS`.

## 3. Suba

```bash
docker compose -f docker-compose.prod.yml up -d --build --wait
```

Abra `https://encurta.exemplo.com` e crie a primeira conta.

Para conferir: `curl https://encurta.exemplo.com/api/health` deve responder `{"status":"ok","database":true,...}`.

## 4. Base de regiões (opcional)

```bash
docker compose -f docker-compose.prod.yml exec api python scripts/download_geoip.py
docker compose -f docker-compose.prod.yml restart api
```

Repita uma vez por mês para atualizar a base.

## Destinos perigosos (opcional)

Para recusar links de malware e golpes, defina `SAFE_BROWSING_API_KEY` no `.env` (veja
[Destinos bloqueados](../README.md#destinos-bloqueados)). Para bloquear domínios por conta própria:

```bash
docker compose -f docker-compose.prod.yml exec api sh -c 'echo golpe.com >> data/blocklist.txt'
```

O serviço `worker` verifica uma vez por dia os links ativos e pausa os que passaram a ser perigosos.

## Domínios próprios

Cada espaço pode usar o próprio domínio nos links. Em **Integrações**, cadastre o domínio e, no DNS dele, crie:

- um registro `A` (ou `CNAME`) apontando para a VPS;
- o registro `TXT` mostrado na tela, que prova que o domínio é seu.

O worker confere o TXT a cada 10 minutos. Depois da verificação, o Caddy emite o certificado HTTPS no primeiro acesso.
Domínios não verificados não recebem certificado.

## Monitoramento

- **Logs:** em JSON, um evento por linha, com o `request_id` também devolvido no cabeçalho `X-Request-Id`. Veja com
  `docker compose -f docker-compose.prod.yml logs -f api worker`.
- **Saúde:** `GET /api/health` responde 503 se o banco cair. Use num monitor externo, como o UptimeRobot.
- **Métricas:** defina `METRICS_TOKEN` e aponte o Prometheus para `https://seu-dominio/metrics`, com o cabeçalho
  `Authorization: Bearer <token>`. Há tempo de resposta por rota, acessos aos links por resultado e o tamanho da fila
  de webhooks.

## Atualizar

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build --wait
```

As migrações rodam sozinhas quando a API reinicia. Antes de atualizar, confira se a cópia mais recente em `backups/` é de hoje.

## Cópias do banco

As cópias ficam em `backups/` no servidor, com uma por dia, guardadas por `BACKUP_KEEP_DAYS` dias (padrão 7). Leve-as
também para fora da VPS, por exemplo com `rclone` ou `rsync`. Para restaurar:

```bash
gunzip -c backups/shortener_db-AAAA-MM-DD-HHMM.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T db psql -U "$DB_USER" -d "$DB_NAME"
```

Restaure em um banco vazio. Para recriar o banco, **apagando os dados atuais**, use
`docker compose -f docker-compose.prod.yml down` e `docker volume rm url-shortener_postgres_data`.

## Ajustes

| Variável | Para quê | Padrão |
|---|---|---|
| `SITE_ADDRESS` | Domínio do site | `localhost` |
| `API_WORKERS` | Processos da API; um por núcleo é um bom começo | `2` |
| `BACKUP_KEEP_DAYS` | Dias que as cópias ficam em `backups/` | `7` |

Para testar no seu computador antes de publicar, deixe `SITE_ADDRESS=localhost` e abra <https://localhost>. O navegador
avisa que o certificado não é confiável, porque é um certificado local.

## Imagens prontas

A cada tag `v*` (por exemplo `v1.0.0`), o GitHub Actions publica as imagens no GitHub Container Registry:

- `ghcr.io/enderjgv/url-shorterner-api`
- `ghcr.io/enderjgv/url-shorterner-web`

Para usá-las em vez de compilar no servidor, defina no `.env`:

```dotenv
API_IMAGE=ghcr.io/enderjgv/url-shorterner-api:1.0.0
WEB_IMAGE=ghcr.io/enderjgv/url-shorterner-web:1.0.0
```

e rode `docker compose -f docker-compose.prod.yml up -d --no-build --wait`.
