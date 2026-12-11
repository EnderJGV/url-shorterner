from pathlib import Path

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

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
