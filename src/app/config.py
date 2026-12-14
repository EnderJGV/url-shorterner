from pathlib import Path
from typing import Literal

from pydantic import IPvAnyAddress, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Raiz do projeto, para achar o .env de qualquer diretório
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str
    db_user: str
    db_password: str

    # Origens do front-end separadas por vírgula, ex.: https://app.exemplo.com
    cors_origins: str = ""

    # Com HTTPS, use true: o navegador deixa de enviar o login por conexões sem proteção
    cookie_secure: bool = False
    # false impede novas contas
    allow_signup: bool = True
    # Endereço da interface, usado nos links enviados por e-mail. Vazio: o do Vite, em desenvolvimento
    app_url: str = ""

    # E-mail. Sem SMTP_HOST, os e-mails só aparecem no log da API
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "URL Shortener <nao-responda@localhost>"
    # starttls (porta 587), ssl (porta 465) ou none (Mailpit, em desenvolvimento)
    smtp_tls: Literal["starttls", "ssl", "none"] = "starttls"

    # Domínio dos links curtos, se for diferente do APP_URL. Links para ele são recusados, para não haver loop
    short_url_base: str = ""
    # Domínios que não podem ser destino, um por linha
    blocklist_path: Path = Path("data/blocklist.txt")
    # Opcional: chave da Google Safe Browsing, para recusar endereços de malware e golpes
    safe_browsing_api_key: str = ""

    # Só para desenvolvimento: deixa webhooks apontarem para a rede local (localhost, 192.168...)
    allow_private_webhooks: bool = False

    # json: uma linha JSON por evento, com request_id. Vazio: o formato normal do Uvicorn
    log_format: str = ""
    # Libera /metrics (Prometheus) para quem enviar Authorization: Bearer <token>. Vazio: desligado
    metrics_token: str = ""

    # false desliga o limite de tentativas e de requisições (não use em produção)
    rate_limit_enabled: bool = True

    # Base que informa a região dos acessos (scripts/download_geoip.py)
    geoip_db_path: Path = Path("data/geoip.mmdb")
    # Só para desenvolvimento: IP público usado na região dos acessos feitos do próprio computador ou rede
    local_access_ip: IPvAnyAddress | None = None

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    @field_validator("local_access_ip", mode="before")
    @classmethod
    def empty_ip_means_none(cls, value: object) -> object:
        return value or None

    @field_validator("cors_origins")
    @classmethod
    def cors_origins_must_be_explicit(cls, value: str) -> str:
        if "*" in value:
            raise ValueError("CORS_ORIGINS não aceita *: qualquer site poderia usar o login de quem o visita")
        return value

    @property
    def app_base_url(self) -> str:
        return self.app_url.rstrip("/") or "http://localhost:5173"

    @property
    def blocklist_file(self) -> Path:
        return BASE_DIR / self.blocklist_path

    @property
    def geoip_file(self) -> Path:
        return BASE_DIR / self.geoip_db_path  # um caminho absoluto é mantido

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
