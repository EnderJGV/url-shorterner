"""Região aproximada de um IP, consultada em um arquivo local: o IP não sai do servidor nem é gravado."""
import ipaddress
import logging
from functools import lru_cache
from typing import NamedTuple

import maxminddb

from app.config import settings

logger = logging.getLogger("uvicorn.error")


class Location(NamedTuple):
    country: str | None = None
    region: str | None = None
    city: str | None = None


@lru_cache(maxsize=1)
def get_reader() -> maxminddb.Reader | None:
    try:
        return maxminddb.open_database(settings.geoip_file)
    except (OSError, maxminddb.InvalidDatabaseError):
        logger.warning(
            "Sem a base de regiões, os acessos são gravados sem país, estado e cidade. "
            "Para baixar: uv run scripts/download_geoip.py"
        )
        return None


def get_provider() -> str | None:
    """De quem é a base em uso. A licença das duas exige mostrar o crédito."""
    reader = get_reader()
    if reader is None:
        return None
    return "maxmind" if reader.metadata().database_type.startswith("Geo") else "dbip"


def _name(place: dict | None) -> str | None:
    names = (place or {}).get("names") or {}
    name = names.get("pt-BR") or names.get("en")
    return name[:100] if name else None


def locate(ip: str | None) -> Location:
    reader = get_reader()
    if reader is None or not ip:
        return Location()
    try:
        address = ipaddress.ip_address(ip)
        # IPv4 recebido em uma conexão IPv6, como ::ffff:8.8.8.8
        address = getattr(address, "ipv4_mapped", None) or address
        if address.is_private and settings.local_access_ip:
            address = settings.local_access_ip
        record = reader.get(address)
    except (ValueError, maxminddb.InvalidDatabaseError):
        return Location()

    country = ((record or {}).get("country") or {}).get("iso_code")
    if not country or country == "ZZ":  # ZZ: país desconhecido
        return Location()
    return Location(
        country=country,
        region=_name(next(iter(record.get("subdivisions") or []), None)),
        city=_name(record.get("city")),
    )
