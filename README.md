<div align="center">

# URL Shortener

**Encurtador de URLs com alias personalizado, expiração por data ou cliques e painel de acessos.**

[![Python](https://img.shields.io/badge/Python-3.15+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.1-D71F00?logo=sqlalchemy&logoColor=white)](https://www.sqlalchemy.org/)
[![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-0E7490?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![CI](https://github.com/EnderJGV/url-shorterner/actions/workflows/ci.yml/badge.svg)](https://github.com/EnderJGV/url-shorterner/actions/workflows/ci.yml)
[![Licença: uso não comercial](https://img.shields.io/badge/licen%C3%A7a-uso%20n%C3%A3o%20comercial-orange)](LICENSE)

[Como iniciar](#como-iniciar) •
[API](#api) •
[Arquitetura](#arquitetura) •
[Roadmap](#roadmap) •
[Contribuindo](#contribuindo)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/tela-escura.png">
  <img src="docs/tela-clara.png" alt="Dashboard com os totais, o gráfico de acessos por dia, os links mais acessados e os aparelhos" width="800">
</picture>

</div>

---

## Funcionalidades

- **Links curtos:** código aleatório de 6 caracteres, gerado com o módulo `secrets`.
- **Alias personalizado:** escolha o final do link, como `/meu-link`.
- **Expiração flexível:** por data, por número de cliques ou pelos dois. O limite de cliques é exato, mesmo com acessos
  simultâneos.
- **Registro de acessos:** data, aparelho, região e origem de cada clique, gravados depois da resposta para não atrasar o redirecionamento.
- **Validação na entrada:** URLs inválidas, datas passadas e aliases reservados são recusados com mensagens claras.
- **Destinos bloqueados:** links para o próprio encurtador, para domínios da sua lista de bloqueio ou marcados como
  malware ou golpe pelo Google Safe Browsing são recusados. Veja [Destinos bloqueados](#destinos-bloqueados).
- **Contas:** cada pessoa entra com e-mail e senha e vê só os próprios links. O e-mail é confirmado por um link, e
  quem esquece a senha recebe um link para criar outra.
- **Espaços:** separe links por projeto, cliente ou equipe. Cada espaço tem os próprios links e acessos, e a troca
  fica no menu lateral.
- **Webhooks:** receba um POST assinado quando um link é criado, editado, excluído ou acessado, com novas tentativas
  automáticas.
- **Chaves de API:** use a API em scripts e automações sem login, com uma chave presa a um espaço.
- **Atividade:** veja quem criou, editou, pausou ou excluiu cada link e quem entrou no espaço.
- **Equipes:** convide pessoas por e-mail para um espaço, como dono, editor (cria e edita links) ou leitor (só vê).
- **Dashboard:** acessos por dia, horários de pico, links mais acessados, região com a bandeira de cada país, origem,
  campanha e aparelhos, com comparação ao período anterior.
- **Mais métricas:** visitantes únicos por dia (sem guardar o IP), navegadores, sistemas, mapa-múndi dos acessos e
  comparação de até 5 links no mesmo gráfico.
- **Alertas e relatório:** aviso por e-mail ou webhook quando um link passa de N acessos ou está perto de expirar, e
  resumo semanal por e-mail toda segunda de manhã.
- **Período flexível:** atalhos de 7, 30 e 90 dias ou datas escolhidas, no dashboard, nos dados de cada link e na
  exportação.
- **Links de campanha:** monte variações com UTM para saber se o acesso veio do Instagram, do WhatsApp ou do e-mail.
- **Exportação:** baixe os acessos em CSV, pronto para abrir no Excel.
- **Privacidade:** a região é descoberta no próprio servidor, e o IP de quem acessa nunca é gravado. Os visitantes únicos
  vêm de um hash com um sal diário, apagado depois de 2 dias.
- **Proteção contra abuso:** limite de tentativas de login e de cadastro, de requisições ao painel e de acessos por IP.
- **Gestão de links:** criar, editar, pausar, excluir, copiar e gerar QR code, com abas por status, busca e ordenação.
  Clicar em um link abre todos os dados dele.
- **Organização:** tags com filtro, ações em lote (pausar, reativar, marcar e excluir vários) e importação de até 500 links
  de um CSV.
- **Redirecionamento inteligente:** destino por sistema (App Store no iPhone, Play Store no Android), aparelho, país ou
  idioma, teste A/B com porcentagens, prévia própria no WhatsApp e nas redes sociais e escolha entre 301, 302, 307 e 308.
- **Lixeira:** links excluídos ficam 30 dias na lixeira e podem ser restaurados com os acessos.
- **Mais controle por link:** senha, data de início, página alternativa para quando o link estiver indisponível e
  domínio próprio, como `go.suaempresa.com`, com HTTPS automático.
- **Destino editável:** troque a URL original sem mudar o link curto nem o QR code já impresso.
- **Interface web:** painel com menu lateral, tema claro e escuro, pronta para celular. Pode ser instalada como app
  (PWA) e tem atalhos de teclado: `n` cria um link, `/` busca, `g d` e `g l` navegam e `?` mostra todos.
- **Idiomas:** português, inglês e espanhol, escolhidos pelo navegador ou no menu lateral. A tradução cobre o menu, as
  telas de entrada, o dashboard, a lista de links e as mensagens de erro da API; o resto ainda aparece em português. Para
  traduzir mais, acrescente o texto em `frontend/src/locales/en.ts` e `frontend/src/locales/es.ts` e use `t('texto')` no
  componente.
- **Documentação interativa:** Swagger UI e ReDoc gerados a partir do código.
- **Pronto para publicar:** imagens Docker, HTTPS automático com Caddy e cópia diária do banco. Veja
  [Publicar](#publicar).

## Tecnologias

| Camada | Ferramenta |
|---|---|
| Interface | [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/) e [flag-icons](https://github.com/lipis/flag-icons) |
| API | [FastAPI](https://fastapi.tiangolo.com/) e [Pydantic](https://docs.pydantic.dev/) |
| Persistência | [SQLAlchemy 2](https://www.sqlalchemy.org/) e [Psycopg 3](https://www.psycopg.org/psycopg3/) |
| Banco de dados | [PostgreSQL 16](https://www.postgresql.org/) |
| Ambiente | [uv](https://docs.astral.sh/uv/) e [Docker Compose](https://docs.docker.com/compose/) |

## Como iniciar

### Pré-requisitos

- [uv](https://docs.astral.sh/uv/getting-started/installation/), que instala o Python 3.15 se for preciso
- [Docker](https://docs.docker.com/get-started/get-docker/) com Docker Compose
- [Node.js](https://nodejs.org/) 22.12 ou mais recente, para a interface web

### Instalação

**1. Clone o repositório**

```bash
git clone https://github.com/EnderJGV/url-shorterner.git
cd url-shorterner
```

**2. Crie o `.env`** e troque o valor de `DB_PASSWORD`

```bash
cp .env.example .env
```

**3. Suba o banco**

```bash
docker compose up -d --wait
```

Na primeira vez, o banco é criado com as credenciais do `.env`. As tabelas são criadas pela API, no próximo passo.

O mesmo comando sobe o [Mailpit](https://mailpit.axllent.org/), que recebe os e-mails da aplicação sem enviá-los de
verdade. Para ler os e-mails de confirmação e de nova senha, abra <http://localhost:8025>.

**4. Instale as dependências e inicie a API**

```bash
uv sync
uv run fastapi dev src/app/main.py
```

Ao iniciar, a API aplica as [migrações](#migrações) que faltarem.

**5. Opcional: baixe a base de regiões** (cerca de 60 MB) e reinicie a API

```bash
uv run scripts/download_geoip.py
```

Sem ela, tudo funciona, mas os acessos são gravados sem país, estado e cidade.

**6. Em outro terminal, inicie o worker**, que entrega os webhooks e faz as limpezas periódicas

```bash
uv run python -m app.worker
```

**7. Em outro terminal, inicie a interface web**

```bash
cd frontend
npm install
npm run dev
```

| Endereço | O que é |
|---|---|
| <http://localhost:5173> | Interface web |
| <http://127.0.0.1:8000/docs> | Swagger UI, para testar a API pelo navegador |
| <http://127.0.0.1:8000/redoc> | Documentação em formato de leitura |

Abra a interface e crie sua conta. **A primeira conta recebe os links criados antes de existir login**, se houver.

Para parar o banco sem perder os dados, use `docker compose down`.

### Publicar

Para colocar no ar numa VPS, com HTTPS e cópias diárias do banco, siga o [guia de deploy](docs/deploy.md). Em resumo:

```bash
cp .env.example .env   # troque DB_PASSWORD e defina SITE_ADDRESS com o seu domínio
docker compose -f docker-compose.prod.yml up -d --build --wait
```

### Variáveis de ambiente

| Variável | Descrição | Padrão |
|---|---|---|
| `DB_HOST` | Endereço do banco | `localhost` |
| `DB_PORT` | Porta do banco | `5432` |
| `DB_NAME` | Nome do banco | obrigatória |
| `DB_USER` | Usuário do banco | obrigatória |
| `DB_PASSWORD` | Senha do banco | obrigatória |
| `CORS_ORIGINS` | Endereços do site, separados por vírgula, se ele estiver em outro domínio | vazio |
| `COOKIE_SECURE` | Use `true` quando o site estiver em HTTPS | `false` |
| `ALLOW_SIGNUP` | `false` impede a criação de novas contas | `true` |
| `RATE_LIMIT_ENABLED` | `false` desliga os [limites](#limites). Não use em produção | `true` |
| `APP_URL` | Endereço da interface, usado nos links enviados por e-mail | `http://localhost:5173` |
| `SMTP_HOST` | Servidor de e-mail. Vazio: os e-mails só aparecem no log da API | vazio |
| `SMTP_PORT` | Porta do servidor de e-mail | `587` |
| `SMTP_USER` e `SMTP_PASSWORD` | Login no servidor de e-mail, se ele pedir | vazio |
| `SMTP_FROM` | Remetente dos e-mails | `URL Shortener <nao-responda@localhost>` |
| `SMTP_TLS` | `starttls` (porta 587), `ssl` (porta 465) ou `none` (Mailpit) | `starttls` |
| `SHORT_URL_BASE` | Domínio dos links curtos, se for diferente do `APP_URL`. Links para ele são recusados | vazio |
| `BLOCKLIST_PATH` | Arquivo com os [domínios bloqueados](#destinos-bloqueados) | `data/blocklist.txt` |
| `SAFE_BROWSING_API_KEY` | Chave da Google Safe Browsing. Vazio: não consulta | vazio |
| `LOG_FORMAT` | `json` grava uma linha JSON por evento, com o `request_id` da requisição | vazio |
| `METRICS_TOKEN` | Libera `/metrics` (Prometheus) para quem enviar `Authorization: Bearer <token>` | vazio |
| `ALLOW_PRIVATE_WEBHOOKS` | Só para desenvolvimento: aceita webhooks na rede local | `false` |
| `GEOIP_DB_PATH` | Arquivo com a base de regiões | `data/geoip.mmdb` |
| `LOCAL_ACCESS_IP` | Só para desenvolvimento: seu IP público, usado na região dos acessos locais | vazio |

As variáveis da interface são opcionais e estão em [`frontend/.env.example`](frontend/.env.example).

### Testes

```bash
uv run pytest                  # API, com o banco rodando
cd frontend && npm test        # interface
```

Os testes da API criam e usam um banco separado, `<DB_NAME>_test`, sem tocar nos seus dados.

Os testes de ponta a ponta abrem o app no Chromium, no computador e no celular, com o banco rodando:

```bash
cd frontend
npx playwright install chromium   # uma vez
npm run e2e
```

Eles sobem a própria API (porta 8011) e o build da interface (porta 5174), sem mexer no que você já tem rodando, e
usam o mesmo banco de testes da API.

### Migrações

As tabelas são versionadas com [Alembic](https://alembic.sqlalchemy.org/). Depois de mudar `src/app/models.py`:

```bash
uv run alembic revision --autogenerate --rev-id 0003 -m "o que mudou"
```

Revise o arquivo criado em `migrations/versions/`. Ele é aplicado quando a API inicia ou com `uv run alembic upgrade head`.
Antes de migrar um banco com dados importantes, faça uma cópia com `pg_dump`.

### Região e origem dos acessos

- **Base de regiões:** [DB-IP City Lite](https://db-ip.com/db/lite.php), gratuita, com licença CC BY 4.0. É atualizada todo
  mês: rode `uv run scripts/download_geoip.py` de novo para renovar.
- **Precisão:** o país costuma estar certo, mas a cidade pode errar, e VPN ou rede móvel distorcem o resultado. Acessos
  do próprio computador ou da rede local não têm região, a não ser que você preencha `LOCAL_ACCESS_IP` com o seu IP
  público. Deixe vazio ao publicar.
- **Atrás de um proxy** (Nginx, Caddy, Cloudflare), defina `FORWARDED_ALLOW_IPS` no ambiente da API com o IP do proxy. Sem
  isso, todos os acessos parecem vir dele. Não use `*` se a API também for acessível diretamente: qualquer pessoa
  poderia inventar o próprio IP.
- **Origem:** vem do `utm_source`, do site anterior ou do navegador embutido do aplicativo, nessa ordem. Do site, só o
  domínio é gravado.
- **UTM:** os parâmetros `utm_*` colocados no link curto são registrados e repassados ao destino.

## API

As rotas em `/api/links` e `/api/stats` exigem login e valem para um espaço: o informado no cabeçalho
`X-Workspace-Id` (ou em `?workspace=`) ou, sem ele, o primeiro da conta. Para usar o `curl`, entre uma vez e guarde o cookie:

```bash
curl -c cookies.txt -X POST http://127.0.0.1:8000/api/auth/login   -H "Content-Type: application/json"   -d '{"email": "voce@exemplo.com", "password": "sua-senha"}'
```

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/auth/register` | Cria a conta e já entra |
| `POST` | `/api/auth/login` | Entra |
| `POST` | `/api/auth/logout` | Sai |
| `GET` | `/api/auth/me` | Mostra quem está conectado e se o e-mail já foi confirmado |
| `POST` | `/api/auth/forgot-password` | Envia o link para criar uma nova senha. Responde igual se o e-mail não tiver conta |
| `POST` | `/api/auth/reset-password` | Troca a senha com o link do e-mail, sai dos outros aparelhos e já entra |
| `POST` | `/api/auth/verify-email` | Confirma o e-mail com o link enviado no cadastro |
| `POST` | `/api/auth/resend-verification` | Envia de novo o link de confirmação |
| `GET` | `/api/workspaces` | Lista os seus espaços, com o seu papel em cada um |
| `POST` | `/api/workspaces` | Cria um espaço |
| `PATCH` | `/api/workspaces/{id}` | Renomeia o espaço (só quem é dono) |
| `DELETE` | `/api/workspaces/{id}` | Exclui o espaço, com os links e acessos (só quem é dono) |
| `GET` | `/api/workspaces/{id}/members` | Pessoas do espaço e convites pendentes |
| `POST` | `/api/workspaces/{id}/invites` | Convida por e-mail, como `owner`, `editor` ou `viewer` (só quem é dono) |
| `DELETE` | `/api/workspaces/{id}/invites/{invite_id}` | Cancela um convite |
| `PATCH` | `/api/workspaces/{id}/members/{user_id}` | Troca o papel de alguém. O espaço sempre mantém um dono |
| `DELETE` | `/api/workspaces/{id}/members/{user_id}` | Remove alguém, ou sai do espaço se for você |
| `GET` | `/api/workspaces/{id}/api-keys` | Lista as chaves de API ativas (só quem é dono) |
| `POST` | `/api/workspaces/{id}/api-keys` | Cria uma chave, `editor` ou `viewer`. O valor aparece só nesta resposta |
| `DELETE` | `/api/workspaces/{id}/api-keys/{key_id}` | Revoga a chave |
| `GET` | `/api/workspaces/{id}/webhooks` | Lista os webhooks (só quem é dono) |
| `POST` | `/api/workspaces/{id}/webhooks` | Cria um webhook. O segredo da assinatura aparece só nesta resposta |
| `PATCH` | `/api/workspaces/{id}/webhooks/{webhook_id}` | Muda o endereço, os eventos ou desativa. Reativar zera as falhas |
| `DELETE` | `/api/workspaces/{id}/webhooks/{webhook_id}` | Exclui o webhook |
| `POST` | `/api/workspaces/{id}/webhooks/{webhook_id}/test` | Envia um evento `ping` na hora e devolve o resultado |
| `GET` | `/api/workspaces/{id}/webhooks/{webhook_id}/deliveries` | As 20 entregas mais recentes |
| `GET` | `/api/invites/{token}` | Mostra o convite (espaço, quem convidou e o papel). Não exige login |
| `POST` | `/api/invites/accept` | Aceita o convite. Exige estar conectado com o e-mail convidado |
| `POST` | `/api/links` | Cria um link curto |
| `GET` | `/api/links` | Lista os links, do mais novo para o mais antigo. Com `tag`, só os da tag; com `trash=true`, os da lixeira |
| `GET` | `/api/links/{code}` | Mostra o status e os cliques, sem contar como acesso |
| `PATCH` | `/api/links/{code}` | Edita, pausa ou reativa um link |
| `DELETE` | `/api/links/{code}` | Manda o link para a lixeira. Com `permanent=true`, apaga de vez um link da lixeira |
| `POST` | `/api/links/{code}/restore` | Tira o link da lixeira |
| `POST` | `/api/links/bulk` | Cria até 500 links. Cada item volta com o código ou o erro |
| `POST` | `/api/links/batch` | A mesma ação em vários links: `pause`, `resume`, `delete`, `restore`, `purge`, `add_tag` ou `remove_tag` |
| `GET` | `/api/tags` | Tags do espaço, com quantos links cada uma tem |
| `PATCH` | `/api/tags/{id}` | Renomeia a tag ou troca a cor |
| `DELETE` | `/api/tags/{id}` | Tira a tag de todos os links |
| `GET` | `/api/workspaces/{id}/domains` | Domínios próprios, com o registro TXT de verificação |
| `POST` | `/api/workspaces/{id}/domains` | Cadastra um domínio (só quem é dono) |
| `POST` | `/api/workspaces/{id}/domains/{domain_id}/verify` | Confere o registro TXT agora |
| `DELETE` | `/api/workspaces/{id}/domains/{domain_id}` | Remove o domínio. Os links continuam no domínio padrão |
| `GET` | `/api/links/{code}/stats` | Acessos de um link por dia, aparelho, região, origem e campanha |
| `GET` | `/api/stats` | Acessos de todos os seus links somados, com os mais acessados |
| `GET` | `/api/audit` | Atividade do espaço, da mais recente para a mais antiga. Com `code`, só a de um link; continue com `before` |
| `GET` | `/api/stats/compare` | Acessos por dia de 2 a 5 links (`codes=a,b,c`), no mesmo período |
| `GET` | `/api/links/{code}/alerts` | Alertas do link |
| `POST` | `/api/links/{code}/alerts` | Cria um alerta: `clicks_over` (N acessos) ou `expiring_soon` (N horas antes), por `email` ou `webhook` |
| `DELETE` | `/api/alerts/{id}` | Exclui um alerta |
| `PUT` | `/api/workspaces/{id}/preferences` | Liga ou desliga o seu relatório semanal deste espaço |
| `PATCH` | `/api/auth/me` | Atualiza o fuso da conta, usado no horário do relatório |
| `GET` | `/api/clicks.csv` | Baixa os acessos do período. Com `code`, só os de um link |
| `GET` | `/api/health` | Mostra se a API e o banco estão funcionando. Não exige login |
| `GET` | `/{code}` | Redireciona para a URL original |

### Chaves de API

Para scripts e automações, crie uma chave em **Integrações** e envie no cabeçalho `Authorization`, sem cookie:

```bash
curl -X POST http://127.0.0.1:8000/api/links \n  -H "Authorization: Bearer us_ab12cd34_..." \n  -H "Content-Type: application/json" \n  -d '{"original_url": "https://example.com"}'
```

A chave vale para as rotas de links, acessos, atividade e CSV de um único espaço, com no máximo o papel de quem a
criou. Ela não acessa a conta nem gerencia espaços e equipes. As ações aparecem na atividade em nome de quem criou a
chave.

### Webhooks

Cada evento escolhido (`link.created`, `link.updated`, `link.deleted` ou `click.created`) vira um `POST` com JSON:

```json
{"event": "link.created", "created_at": "2026-12-13T18:00:00+00:00", "data": {"code": "promo", "original_url": "https://example.com/", ...}}
```

- **Assinatura:** o cabeçalho `X-Signature` traz `sha256=` e o HMAC-SHA256 do corpo com o segredo do webhook. Compare
  com o que você calcular antes de confiar no conteúdo.
- **Entrega:** feita pelo worker (`uv run python -m app.worker`), com até 8 tentativas e espera crescente entre elas.
  Depois de 5 eventos seguidos sem entrega, o webhook é desativado.
- **Rede interna:** endereços como `localhost`, `10.x` e `192.168.x` são recusados. Para testar no seu computador, use
  `ALLOW_PRIVATE_WEBHOOKS=true`.
- **Privacidade:** `click.created` traz o aparelho, a região, a origem e as UTMs, nunca o IP.
- **Alertas:** o evento `alert.fired` chega quando um alerta com canal `webhook` dispara.

### Criar um link

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8000/api/links \
  -H "Content-Type: application/json" \
  -d '{"original_url": "https://example.com", "custom_alias": "meu-link", "max_clicks": 5}'
```

<details>
<summary>No Windows (PowerShell)</summary>

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/auth/login -Method Post -ContentType "application/json" `
  -Body '{"email": "voce@exemplo.com", "password": "sua-senha"}' -SessionVariable sessao

Invoke-RestMethod http://127.0.0.1:8000/api/links -WebSession $sessao -Method Post -ContentType "application/json" `
  -Body '{"original_url": "https://example.com", "custom_alias": "meu-link", "max_clicks": 5}'
```

</details>

Resposta `201 Created`:

```json
{
  "code": "meu-link",
  "original_url": "https://example.com/",
  "expires_at": null,
  "max_clicks": 5,
  "is_active": true
}
```

| Campo | Obrigatório | Regra |
|---|:---:|---|
| `original_url` | sim | URL `http` ou `https`, até 2048 caracteres |
| `custom_alias` | não | 3 a 20 letras, números, `_` ou `-`. Nomes como `docs` e `links` são reservados |
| `expires_at` | não | Data futura com fuso, como `2099-12-31T23:59:59-03:00` |
| `max_clicks` | não | Inteiro maior que 0 |
| `tags` | não | Até 20 nomes, de até 40 caracteres. Tags novas são criadas no espaço |
| `password` | não | De 4 a 128 caracteres. Quem acessar precisa digitar a senha |
| `starts_at` | não | Antes desta data, o link responde que ainda não está disponível |
| `fallback_url` | não | Para onde vai quem acessa o link pausado, expirado ou antes do início |
| `domain` | não | Um domínio próprio já verificado do espaço |
| `rules` | não | Até 20 regras `{kind, value, url, weight}`. `kind`: `os` (`ios`, `android`, `windows`, `macos`, `linux`), `device` (`mobile`, `tablet`, `desktop`), `country` (`BR`...), `language` (`pt`, `en-us`...) ou `ab`, com `weight` em %. A primeira regra que bate vale; sem nenhuma, o A/B sorteia |
| `og_title`, `og_description`, `og_image` | não | Prévia mostrada a robôs como o do WhatsApp, no lugar do redirecionamento |
| `redirect_type` | não | `301`, `302`, `307` (padrão) ou `308` |

### Consultar um link

```bash
curl -b cookies.txt http://127.0.0.1:8000/api/links/meu-link
```

A resposta traz os campos acima e também `created_at`, `clicks` e `status` (`active`, `paused` ou `expired`).

### Editar, pausar ou excluir

```bash
curl -b cookies.txt -X PATCH http://127.0.0.1:8000/api/links/meu-link   -H "Content-Type: application/json"   -d '{"original_url": "https://example.com/nova-pagina", "max_clicks": null}'

curl -b cookies.txt -X DELETE http://127.0.0.1:8000/api/links/meu-link
```

No `PATCH`, só os campos enviados mudam: `original_url`, `expires_at`, `max_clicks` e `is_active` (`false` pausa o link).
Use `null` para remover a data ou o limite. O código não pode ser trocado, para não quebrar links já compartilhados. A
exclusão não pode ser desfeita.

### Consultar os acessos

```bash
curl -b cookies.txt "http://127.0.0.1:8000/api/links/meu-link/stats?days=7&tz=America/Sao_Paulo"
```

| Parâmetro | Regra | Padrão |
|---|---|---|
| `days` | `7`, `30` ou `90`, contando hoje | `30` |
| `start` e `end` | Período personalizado, como `2026-03-01` e `2026-03-15`, inclusive. Juntos, substituem `days`. Até 366 dias | vazio |
| `tz` | Fuso que define em que dia cada acesso é contado | `UTC` |

Os mesmos parâmetros valem para `/api/stats` e `/api/clicks.csv`.

A resposta traz `total`, `period_total`, `previous_total` (o período anterior, para comparar), `last_access`, `by_day`,
`by_hour` (por dia da semana e hora), `devices`, `countries`, `regions`, `cities`, `sources` e
`campaigns`. Nas listas, nulo reúne os acessos sem aquela informação. Os aparelhos são estimados pelo user agent, e
`bot` reúne robôs e prévias automáticas de link, como as do WhatsApp.

### Destinos bloqueados

Ao criar um link ou trocar o destino, a API recusa com `422`:

- **O próprio encurtador**, para um link não apontar para outro e criar um loop. O domínio vem de `APP_URL`,
  `SHORT_URL_BASE` e do endereço da própria API.
- **Domínios da lista de bloqueio**, no arquivo `BLOCKLIST_PATH`, incluindo os subdomínios. Um domínio por linha, e `#`
  começa um comentário. O arquivo é relido sozinho quando muda.
- **Endereços de malware e golpes**, se `SAFE_BROWSING_API_KEY` estiver definida. Crie a chave no
  [Google Cloud](https://developers.google.com/safe-browsing/v4/get-started). Se o Google não responder, o link é aceito,
  para o painel não travar. A Safe Browsing é gratuita só para uso não comercial; para uso comercial, o Google
  oferece a [Web Risk API](https://cloud.google.com/web-risk).

Um destino pode virar perigoso depois de criado. O worker pausa esses links uma vez por dia. Para verificar na hora:

```bash
uv run scripts/check_links.py            # pausa e lista os links
uv run scripts/check_links.py --dry-run  # só lista
```

### Limites

| O quê | Limite |
|---|---|
| Login com o mesmo e-mail | 5 tentativas erradas a cada 15 minutos, por IP. Acertar a senha zera a contagem |
| Login de um mesmo IP | 20 tentativas a cada 15 minutos |
| Cadastro | 5 contas por hora, por IP |
| Rotas do painel (`/api/links`, `/api/stats`...) | 300 por minuto, por conta |
| Links curtos | 120 acessos por minuto, por IP |

A contagem fica no PostgreSQL, então vale para todos os processos da API. Atrás de um proxy, configure
`FORWARDED_ALLOW_IPS` (veja [Região e origem dos acessos](#região-e-origem-dos-acessos)): sem isso, todos os acessos
parecem vir do mesmo IP e dividem o mesmo limite.

### Acessar um link

Abra <http://127.0.0.1:8000/meu-link> no navegador. A API responde com `307 Temporary Redirect` para a URL original.

### Erros

| Status | Motivo |
|---|---|
| `401 Unauthorized` | Falta entrar, ou o e-mail ou a senha estão errados |
| `403 Forbidden` | O espaço não é seu, ou o seu papel não permite a ação (leitores só veem) |
| `404 Not Found` | O código não existe ou é de outra conta |
| `409 Conflict` | O código ou o e-mail já está em uso |
| `410 Gone` | O link está pausado ou expirou por data ou cliques |
| `429 Too Many Requests` | Passou do [limite](#limites). O cabeçalho `Retry-After` diz quantos segundos esperar |
| `422` | Dados inválidos, como data no passado ou sem fuso |

## Arquitetura

### Fluxo de um acesso

```mermaid
sequenceDiagram
    actor U as Usuário
    participant A as API (FastAPI)
    participant D as PostgreSQL

    U->>A: GET /meu-link
    A->>D: Busca o link pelo código
    D-->>A: Link
    alt Código não existe
        A-->>U: 404 Not Found
    else Pausado ou expirado
        A-->>U: 410 Gone
    else Válido
        A-->>U: 307 para a URL original
        A->>D: Registra o clique em segundo plano
    end
```

### Modelo de dados

```mermaid
erDiagram
    users ||--o{ sessions : abre
    users ||--o{ memberships : participa
    workspaces ||--o{ memberships : tem
    workspaces ||--o{ links : contem
    links ||--o{ click_logs : recebe
    users {
        int id PK
        varchar email UK
        varchar name
        varchar password_hash
        timestamptz created_at
    }
    sessions {
        varchar token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    workspaces {
        int id PK
        varchar name
        timestamptz created_at
    }
    memberships {
        int workspace_id PK
        int user_id PK
        varchar role
    }
    links {
        int id PK
        int workspace_id FK
        varchar code UK
        varchar original_url
        timestamptz expires_at
        int max_clicks
        boolean is_active
        int click_count
        timestamptz created_at
    }
    click_logs {
        int id PK
        int link_id FK
        timestamptz accessed_at
        varchar user_agent
        varchar country
        varchar region
        varchar city
        varchar source
        varchar utm_source
        varchar utm_medium
        varchar utm_campaign
    }
```

### Estrutura do projeto

```text
.
├── .github/workflows/    # Testes automáticos e publicação das imagens no GitHub
├── docs/deploy.md        # Como publicar numa VPS
├── frontend/             # Interface web (React)
│   └── src/
│       ├── api/          # Chamadas à API
│       ├── components/   # Menu, gráficos, filtros de período, formulário, lista e QR code
│       ├── hooks/        # Rotas e tema
│       ├── pages/        # Dashboard, links e acessos de um link
│       └── schemas/      # Validação do formulário
├── migrations/           # Versões do banco (Alembic)
├── scripts/              # Troca de senha e download da base de regiões
├── src/app/              # API
│   ├── auth.py           # Senhas e sessões
│   ├── config.py         # Leitura do .env
│   ├── database.py       # Conexão e sessão do banco
│   ├── export.py         # Acessos em CSV
│   ├── geo.py            # Região a partir do IP
│   ├── main.py           # Início da API e redirecionamento
│   ├── models.py         # Tabelas (SQLAlchemy)
│   ├── routers/          # Rotas da conta e do painel
│   ├── schemas.py        # Entrada e saída da API (Pydantic)
│   ├── services.py       # Status, expiração e registro de cliques
│   ├── stats.py          # Consultas dos gráficos
│   ├── traffic.py        # Origem dos acessos e UTM
│   └── utils.py          # Geração de códigos
├── tests/                # Testes da API
├── Caddyfile             # HTTPS e rotas do site em produção
├── Dockerfile            # Imagens da API e do site
├── docker-compose.yml    # Banco PostgreSQL para desenvolvimento
├── docker-compose.prod.yml # Site, API, banco e cópias em produção
└── pyproject.toml        # Dependências
```

## Roadmap

- [x] Alias personalizado
- [x] Expiração por data e por cliques
- [x] Registro de acessos
- [x] Interface web
- [x] Testes automatizados
- [x] Dashboard com gráficos de acessos
- [x] Editar, pausar e excluir links
- [x] Migrações de banco com Alembic
- [x] Integração contínua com GitHub Actions
- [x] Contas com login
- [x] Região, origem e campanha dos acessos
- [x] Exportação em CSV
- [x] Período personalizado nos gráficos
- [x] Limite de tentativas de login e de requisições
- [x] Recuperação de senha e confirmação do e-mail
- [x] Imagem Docker da API e deploy
- [x] Bloqueio de destinos perigosos
- [x] Espaços, equipes com papéis, convites e registro de atividade
- [x] Chaves de API, webhooks, CLI e extensão de navegador
- [x] Tags, lixeira, criação em massa, ações em lote, senha, agendamento e domínios próprios
- [x] Destino por aparelho, sistema, país e idioma, teste A/B e prévia para redes sociais
- [x] Visitantes únicos, navegadores, mapa-múndi, comparação de links, alertas e relatório semanal
- [x] QR code personalizado, PWA, atalhos de teclado e inglês
- [x] Testes de ponta a ponta, logs em JSON e métricas para o Prometheus
- [ ] Cache de redirecionamentos (hoje cada acesso já grava no banco; um cache só valeria com muito tráfego)
- [ ] Traduzir para o inglês o restante da interface

## Solução de problemas

<details>
<summary><code>password authentication failed</code></summary>

O usuário ou a senha do `.env` não batem com os do banco. O Postgres só lê esses valores ao criar o volume, então
mudar o `.env` depois não altera a senha. Para recriar o banco, **apagando todos os dados**:

```bash
docker compose down -v
docker compose up -d --wait
```

</details>

<details>
<summary><code>port is already allocated</code></summary>

A porta 5432 já está em uso. Mude `DB_PORT` no `.env`, por exemplo para `5433`, e suba o banco de novo.

</details>

<details>
<summary><code>connection refused</code></summary>

O banco não está rodando. Confira com `docker compose ps`.

</details>

<details>
<summary>Mudei os models e a tabela não mudou</summary>

Falta criar a migração. Veja [Migrações](#migrações).

</details>

## Contribuindo

1. Faça um fork e crie uma branch: `git switch -c feat/minha-ideia`
2. Faça commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/)
3. Abra um pull request explicando o que mudou e por quê

Para mudanças grandes, abra antes uma [issue](https://github.com/EnderJGV/url-shorterner/issues) para conversarmos.

Ao enviar um pull request, você concorda que sua contribuição seja distribuída tanto sob a licença não comercial quanto
sob a [licença comercial](COMMERCIAL-LICENSE.md) do projeto.

## Licença

Uso livre para fins **não comerciais**, nos termos da [PolyForm Noncommercial 1.0.0](LICENSE): estudar, modificar e usar
em projetos pessoais, instituições de ensino, ONGs e órgãos públicos.

**Uso comercial exige uma licença paga: US$ 499, pagamento único, por organização.** Veja o que está incluído e como
comprar em [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

Versões publicadas antes desta mudança continuam sob a licença MIT para quem já as obteve.
