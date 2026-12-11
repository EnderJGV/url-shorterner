# URL Shortener

API de encurtador de URLs feita com FastAPI, SQLAlchemy e PostgreSQL.

- Código aleatório de 6 caracteres ou alias personalizado
- Expiração por data e/ou por número de cliques
- Registro de cada acesso (data e user agent)

## Requisitos

- [uv](https://docs.astral.sh/uv/getting-started/installation/) (instala o Python 3.15 se for preciso)
- [Docker](https://docs.docker.com/get-started/get-docker/) com Docker Compose

## Como iniciar

Rode os comandos na raiz do projeto.

**1. Crie o `.env`** e troque o valor de `DB_PASSWORD`:

```powershell
Copy-Item .env.example .env   # Windows (PowerShell)
```

```bash
cp .env.example .env          # Linux/macOS
```

**2. Suba o banco e espere ficar pronto:**

```bash
docker compose up -d --wait
```

Na primeira vez, isso cria o banco com as credenciais do `.env` e as tabelas de `db/init.sql`.

**3. Instale as dependências e inicie a API:**

```bash
uv sync
uv run fastapi dev src/app/main.py
```

A API fica em <http://127.0.0.1:8000> e a documentação interativa em <http://127.0.0.1:8000/docs>.

## Como usar

| Método | Rota | O que faz |
|---|---|---|
| `POST` | `/links` | Cria um link curto |
| `GET` | `/{code}` | Redireciona para a URL original |

Crie um link em `/docs` ou pelo terminal. No PowerShell:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/links -Method Post -ContentType "application/json" -Body '{"original_url": "https://example.com", "custom_alias": "meu-link"}'
```

No Linux/macOS:

```bash
curl -X POST http://127.0.0.1:8000/links \
  -H "Content-Type: application/json" \
  -d '{"original_url": "https://example.com", "custom_alias": "meu-link"}'
```

Depois abra <http://127.0.0.1:8000/meu-link> no navegador.

### Campos de `POST /links`

| Campo | Obrigatório | Regra |
|---|---|---|
| `original_url` | sim | URL `http` ou `https`, até 2048 caracteres |
| `custom_alias` | não | 3 a 20 letras, números, `_` ou `-` |
| `expires_at` | não | Data futura com fuso, ex.: `2099-12-31T23:59:59-03:00` |
| `max_clicks` | não | Inteiro maior que 0 |

### Erros

| Status | Motivo |
|---|---|
| `404` | O código não existe |
| `409` | O alias já está em uso |
| `410` | O link expirou por data ou por cliques |
| `422` | Dados inválidos, como data no passado ou sem fuso |

## Problemas comuns

- **`password authentication failed`**: usuário ou senha do `.env` não batem com os do banco. O Postgres só lê
  esses valores ao criar o volume, então mudar o `.env` depois não altera a senha. Para recriar o banco,
  **apagando todos os dados**: `docker compose down -v` e depois `docker compose up -d --wait`.
- **`port is already allocated`**: a porta 5432 já está em uso. Mude `DB_PORT` no `.env` (ex.: `5433`).
- **`connection refused`**: o banco não está rodando. Confira com `docker compose ps`.

## Mudar as tabelas

Altere `src/app/models.py` e `db/init.sql` juntos. O script só roda em um banco vazio, então um banco que já
existe precisa ser alterado à mão (`ALTER TABLE`) ou recriado com `docker compose down -v`, **que apaga os dados**.

## Parar o banco

```bash
docker compose down      # mantém os dados
```
