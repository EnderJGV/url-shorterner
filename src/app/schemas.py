from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    EmailStr,
    Field,
    HttpUrl,
    StringConstraints,
    field_validator,
)

MAX_URL_LENGTH = 2048  # mesmo tamanho da coluna links.original_url
# Rotas do FastAPI e nomes que a aplicação pode vir a usar
RESERVED_ALIASES = {
    "docs", "redoc", "links", "api", "app", "admin", "assets", "static", "login", "logout", "health",
}


def _must_fit_column(value: HttpUrl) -> HttpUrl:
    if len(str(value)) > MAX_URL_LENGTH:
        raise ValueError(f"original_url deve ter no máximo {MAX_URL_LENGTH} caracteres")
    return value


def _must_be_future(value: datetime) -> datetime:
    if value <= datetime.now(timezone.utc):
        raise ValueError("expires_at deve ser uma data futura")
    return value


OriginalUrl = Annotated[HttpUrl, AfterValidator(_must_fit_column)]
FutureDate = Annotated[AwareDatetime, AfterValidator(_must_be_future)]
MaxClicks = Annotated[int, Field(gt=0, le=2_147_483_647)]  # limite do INTEGER


# Um e-mail com letras maiúsculas é a mesma conta
Email = Annotated[EmailStr, Field(max_length=254), AfterValidator(str.lower)]


class Login(BaseModel):
    email: Email
    password: str = Field(max_length=128)


class Register(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    email: Email
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    name: str
    email: str
    email_verified: bool

    model_config = {"from_attributes": True}


class ForgotPassword(BaseModel):
    email: Email


Token = Annotated[str, StringConstraints(min_length=20, max_length=100)]


class ResetPassword(BaseModel):
    token: Token
    password: str = Field(min_length=8, max_length=128)


class VerifyEmail(BaseModel):
    token: Token


class LinkCreate(BaseModel):
    original_url: OriginalUrl
    custom_alias: str | None = Field(
        default=None, min_length=3, max_length=20, pattern="^[a-zA-Z0-9_-]+$"
    )
    expires_at: FutureDate | None = None
    max_clicks: MaxClicks | None = None

    # Exemplo fixo para o Swagger não preencher expires_at com a hora atual
    model_config = {
        "json_schema_extra": {
            "examples": [{"original_url": "https://example.com", "custom_alias": "meu-link", "max_clicks": 5}]
        }
    }

    @field_validator("custom_alias")
    @classmethod
    def custom_alias_must_not_be_reserved(cls, value: str | None) -> str | None:
        if value is not None and value.lower() in RESERVED_ALIASES:
            raise ValueError("Esse nome é reservado. Escolha outro.")
        return value


class LinkUpdate(BaseModel):
    """Só os campos enviados mudam. `null` remove a data ou o limite de cliques.

    O código não pode ser trocado: links já compartilhados e QR codes impressos parariam de funcionar.
    """

    # Sem None no tipo: estes campos podem faltar, mas não podem ser apagados
    original_url: OriginalUrl = None
    is_active: bool = None
    expires_at: FutureDate | None = None
    max_clicks: MaxClicks | None = None

    model_config = {
        "extra": "forbid",
        "json_schema_extra": {"examples": [{"original_url": "https://example.com/nova-pagina"}]},
    }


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
    status: Literal["active", "paused", "expired"]


class DayClicks(BaseModel):
    date: date
    clicks: int


class DeviceClicks(BaseModel):
    device: Literal["mobile", "tablet", "desktop", "bot", "unknown"]
    clicks: int


class HourClicks(BaseModel):
    weekday: int = Field(description="1 é segunda-feira e 7 é domingo")
    hour: int
    clicks: int


class CountryClicks(BaseModel):
    country: str | None
    clicks: int


class RegionClicks(CountryClicks):
    region: str | None


class CityClicks(RegionClicks):
    city: str | None


class SourceClicks(BaseModel):
    source: str | None
    clicks: int


class CampaignClicks(BaseModel):
    campaign: str | None
    clicks: int


class Stats(BaseModel):
    """Nas listas, nulo reúne os acessos sem aquela informação."""

    total: int
    period_total: int
    previous_total: int = Field(
        description="Acessos do período anterior, de mesmo tamanho e até esta mesma hora"
    )
    last_access: datetime | None
    by_day: list[DayClicks]
    by_hour: list[HourClicks] = Field(description="Só os horários com acessos")
    devices: list[DeviceClicks]
    countries: list[CountryClicks]
    regions: list[RegionClicks]
    cities: list[CityClicks]
    sources: list[SourceClicks]
    campaigns: list[CampaignClicks]


class TopLink(BaseModel):
    code: str
    original_url: str
    clicks: int


class Overview(Stats):
    links_total: int
    links_active: int
    top_links: list[TopLink]


WorkspaceName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class WorkspaceCreate(BaseModel):
    name: WorkspaceName


class WorkspaceUpdate(BaseModel):
    name: WorkspaceName


Role = Literal["owner", "editor", "viewer"]


class MemberResponse(BaseModel):
    user_id: int
    name: str
    email: str
    role: Role


class InviteCreate(BaseModel):
    email: Email
    role: Role = "editor"


class InviteResponse(BaseModel):
    id: int
    email: str
    role: Role
    expires_at: datetime

    model_config = {"from_attributes": True}


class TeamResponse(BaseModel):
    members: list[MemberResponse]
    invites: list[InviteResponse]


class RoleUpdate(BaseModel):
    role: Role


class InvitePreview(BaseModel):
    workspace: str
    invited_by: str | None
    email: str
    role: Role


class InviteAccept(BaseModel):
    token: Token


class WorkspaceResponse(BaseModel):
    id: int
    name: str
    role: Literal["owner", "editor", "viewer"]
    members: int
    links: int


class AuditItem(BaseModel):
    id: int
    action: str
    user_name: str | None
    link_code: str | None
    data: dict
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditItem]
    next_before: int | None


class ApiKeyCreate(BaseModel):
    name: WorkspaceName
    role: Literal["editor", "viewer"] = "editor"


class ApiKeyResponse(BaseModel):
    id: int
    name: str
    prefix: str
    role: Role
    created_by: str | None
    created_at: datetime
    last_used_at: datetime | None

    @classmethod
    def from_key(cls, key, creator: str | None) -> "ApiKeyResponse":
        return cls(
            id=key.id, name=key.name, prefix=key.prefix, role=key.role, created_by=creator,
            created_at=key.created_at, last_used_at=key.last_used_at,
        )


class ApiKeyCreated(ApiKeyResponse):
    token: str


WebhookEvent = Literal["link.created", "link.updated", "link.deleted", "click.created"]


class WebhookCreate(BaseModel):
    url: OriginalUrl
    events: list[WebhookEvent] = Field(min_length=1)


class WebhookUpdate(BaseModel):
    url: OriginalUrl | None = None
    events: list[WebhookEvent] | None = Field(default=None, min_length=1)
    active: bool | None = None


class WebhookResponse(BaseModel):
    id: int
    url: str
    events: list[str]
    active: bool
    failures: int
    created_at: datetime

    model_config = {"from_attributes": True}


class WebhookCreated(WebhookResponse):
    secret: str


class DeliveryResponse(BaseModel):
    id: int
    event: str
    status: Literal["pending", "delivered", "failed"]
    attempts: int
    last_status_code: int | None
    last_error: str | None
    created_at: datetime
    next_attempt_at: datetime

    model_config = {"from_attributes": True}
