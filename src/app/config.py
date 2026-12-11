from pathlib import Path

from pydantic import field_validator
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

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    @field_validator("cors_origins")
    @classmethod
    def cors_origins_must_be_explicit(cls, value: str) -> str:
        if "*" in value:
            raise ValueError("CORS_ORIGINS não aceita *: qualquer site poderia usar o login de quem o visita")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
