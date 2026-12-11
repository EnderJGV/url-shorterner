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

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")


settings = Settings()
