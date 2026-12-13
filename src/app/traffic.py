"""De onde veio um acesso: site ou aplicativo de origem e parâmetros UTM."""
import re
from collections.abc import Mapping
from urllib.parse import parse_qsl, unquote_plus, urlencode, urlsplit, urlunsplit

UTM_FIELDS = ("utm_source", "utm_medium", "utm_campaign")
MAX_LENGTH = 100  # tamanho das colunas

# Nome usado nos gráficos: (domínios e aplicativos, apelidos comuns em utm_source)
NETWORKS = {
    "instagram": (("instagram.com", "com.instagram.android"), ("ig", "insta")),
    "facebook": (("facebook.com", "fb.com", "fb.me", "com.facebook.katana"), ("fb",)),
    "whatsapp": (("whatsapp.com", "wa.me", "com.whatsapp"), ("wa", "wpp", "zap")),
    "gmail": (("mail.google.com", "com.google.android.gm"), ()),
    "google": (("com.google.android.googlequicksearchbox",), ()),
    "x": (("x.com", "twitter.com", "t.co", "com.twitter.android"), ("twitter",)),
    "linkedin": (("linkedin.com", "lnkd.in", "com.linkedin.android"), ()),
    "youtube": (("youtube.com", "youtu.be"), ("yt",)),
    "tiktok": (("tiktok.com",), ()),
    "telegram": (("telegram.org", "t.me", "org.telegram.messenger"), ()),
    "email": ((), ("e-mail", "mail")),
}
ALIASES = {alias: name for name, (_, aliases) in NETWORKS.items() for alias in aliases}

# Aplicativos que abrem o link no próprio navegador e nem sempre informam a origem
IN_APP = {
    "instagram": re.compile("instagram", re.I),
    "facebook": re.compile("fban|fbav", re.I),
    "linkedin": re.compile("linkedinapp", re.I),
    "tiktok": re.compile("tiktok|musical_ly|bytedance", re.I),
}


def _clean(value: str | None, size: int = MAX_LENGTH) -> str | None:
    """Remove caracteres de controle (o Postgres recusa o nulo) e corta no tamanho da coluna."""
    text = "".join(char for char in value or "" if char.isprintable()).strip()
    return text[:size] or None


def _network_of(host: str) -> str:
    for name, (domains, _) in NETWORKS.items():
        if any(host == domain or host.endswith(f".{domain}") for domain in domains):
            return name
    if re.search(r"(^|\.)google(\.[a-z]{2,3}){1,2}$", host):
        return "google"
    return host.removeprefix("www.")


def _referrer_source(referrer: str | None, own_host: str | None) -> str | None:
    """Só o site de origem. O endereço completo pode ter dados pessoais e não é gravado."""
    try:
        host = urlsplit(referrer or "").hostname
    except ValueError:
        return None
    host = _clean(host)
    return _network_of(host) if host and host != own_host else None


def describe_visit(
    headers: Mapping[str, str], params: Mapping[str, str], destination: str, own_host: str | None
) -> dict[str, str | None]:
    """Campos de ClickLog, menos a região."""
    user_agent = _clean(headers.get("user-agent"), 512) or ""
    # Os UTM do link curto valem mais do que os que já estavam no destino
    sent = {**dict(parse_qsl(urlsplit(destination).query)), **params}
    utm = {field: _clean(sent.get(field)) for field in UTM_FIELDS}

    if utm["utm_source"]:
        name = utm["utm_source"].lower()
        source = ALIASES.get(name) or _network_of(name)
    else:
        source = _referrer_source(headers.get("referer"), own_host) or next(
            (name for name, pattern in IN_APP.items() if pattern.search(user_agent)), None
        )
    return {"user_agent": user_agent, "source": source, **utm}


BOT = re.compile(r"bot|crawl|spider|slurp|preview|headless|facebookexternalhit|whatsapp|curl|wget|python", re.I)
PREVIEW_BOT = re.compile(
    r"facebookexternalhit|facebot|whatsapp|twitterbot|slackbot|linkedinbot|telegrambot|discordbot|skypeuripreview"
    r"|pinterest|embedly|vkshare|redditbot|applebot|googlebot|bingbot",
    re.I,
)
SYSTEMS = (
    ("ios", re.compile(r"iphone|ipad|ipod", re.I)),
    ("android", re.compile(r"android", re.I)),
    ("windows", re.compile(r"windows", re.I)),
    ("macos", re.compile(r"macintosh|mac os x", re.I)),
    ("linux", re.compile(r"linux|cros", re.I)),
)


def device_of(user_agent: str) -> str:
    """Mesmas regras dos gráficos (stats.py): bot, tablet, mobile ou desktop."""
    if not user_agent:
        return "unknown"
    if BOT.search(user_agent):
        return "bot"
    if re.search(r"ipad|tablet|android(?!.*mobile)", user_agent, re.I):
        return "tablet"
    if re.search(r"mobi|iphone|android", user_agent, re.I):
        return "mobile"
    return "desktop"


def system_of(user_agent: str) -> str | None:
    return next((name for name, pattern in SYSTEMS if pattern.search(user_agent)), None)


def language_of(accept_language: str | None) -> str | None:
    """O idioma preferido, como "pt-br"."""
    first = (accept_language or "").split(",")[0].split(";")[0].strip().lower()
    return first or None


def is_preview_bot(user_agent: str) -> bool:
    return bool(PREVIEW_BOT.search(user_agent or ""))


def add_campaign(destination: str, params: Mapping[str, str]) -> str:
    """Repassa ao destino os parâmetros utm_* do link curto, sem mexer no resto da URL."""
    utm = {key: value for key, value in params.items() if key.startswith("utm_")}
    if not utm:
        return destination
    url = urlsplit(destination)
    kept = [part for part in url.query.split("&") if part and unquote_plus(part.split("=")[0]) not in utm]
    return urlunsplit(url._replace(query="&".join([*kept, urlencode(utm)])))
