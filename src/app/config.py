from pathlib import Path

from pydantic import IPvAnyAddress, SecretStr, field_validator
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

    # Base que informa a região dos acessos (scripts/download_geoip.py)
    geoip_db_path: Path = Path("data/geoip.mmdb")
    # Com a conta gratuita da MaxMind, o download usa a GeoLite2 no lugar da DB-IP
    maxmind_account_id: str = ""
    maxmind_license_key: SecretStr = SecretStr("")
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
    def geoip_file(self) -> Path:
        return BASE_DIR / self.geoip_db_path  # um caminho absoluto é mantido

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
