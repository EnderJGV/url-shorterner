-- Executado pelo Postgres só quando o volume é criado (banco vazio).
-- Mantenha igual a src/app/models.py.

CREATE TABLE IF NOT EXISTS links (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL,
    original_url VARCHAR(2048) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE,
    max_clicks INTEGER,
    is_active BOOLEAN NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_links_code ON links (code);

CREATE TABLE IF NOT EXISTS click_logs (
    id SERIAL PRIMARY KEY,
    link_id INTEGER NOT NULL REFERENCES links (id),
    accessed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    user_agent VARCHAR(512) NOT NULL
);
