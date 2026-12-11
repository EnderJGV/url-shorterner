from datetime import date, datetime, timezone
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, HttpUrl, field_validator

MAX_URL_LENGTH = 2048  # mesmo tamanho da coluna links.original_url
# Rotas do FastAPI e nomes que a aplicação pode vir a usar
RESERVED_ALIASES = {
    "docs", "redoc", "links", "api", "app", "admin", "assets", "static", "login", "logout", "health",
}


class LinkCreate(BaseModel):
    original_url: HttpUrl
    custom_alias: str | None = Field(
        default=None, min_length=3, max_length=20, pattern="^[a-zA-Z0-9_-]+$"
    )
    expires_at: AwareDatetime | None = None
    max_clicks: int | None = Field(default=None, gt=0, le=2_147_483_647)  # limite do INTEGER

    # Exemplo fixo para o Swagger não preencher expires_at com a hora atual
    model_config = {
        "json_schema_extra": {
            "examples": [{"original_url": "https://example.com", "custom_alias": "meu-link", "max_clicks": 5}]
        }
    }

    @field_validator("original_url")
    @classmethod
    def original_url_must_fit_column(cls, value: HttpUrl) -> HttpUrl:
        if len(str(value)) > MAX_URL_LENGTH:
            raise ValueError(f"original_url deve ter no máximo {MAX_URL_LENGTH} caracteres")
        return value

    @field_validator("custom_alias")
    @classmethod
    def custom_alias_must_not_be_reserved(cls, value: str | None) -> str | None:
        if value is not None and value.lower() in RESERVED_ALIASES:
            raise ValueError("Esse nome é reservado. Escolha outro.")
        return value

    @field_validator("expires_at")
    @classmethod
    def expires_at_must_be_future(cls, value: datetime | None) -> datetime | None:
        if value is not None and value <= datetime.now(timezone.utc):
            raise ValueError("expires_at deve ser uma data futura")
        return value


class LinkResponse(BaseModel):
    code: str
    original_url: HttpUrl
    expires_at: datetime | None
    max_clicks: int | None
    is_active: bool

    model_config = {"from_attributes": True}


class LinkDetails(LinkResponse):
    created_at: datetime
    clicks: int
    status: Literal["active", "expired"]


class DayClicks(BaseModel):
    date: date
    clicks: int


class DeviceClicks(BaseModel):
    device: Literal["mobile", "tablet", "desktop", "bot", "unknown"]
    clicks: int


class Stats(BaseModel):
    total: int
    period_total: int
    last_access: datetime | None
    by_day: list[DayClicks]
    devices: list[DeviceClicks]


class TopLink(BaseModel):
    code: str
    original_url: str
    clicks: int


class Overview(Stats):
    links_total: int
    links_active: int
    top_links: list[TopLink]
