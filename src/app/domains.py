"""Verificação de domínios próprios por um registro TXT no DNS."""
import dns.exception
import dns.resolver

from app import models

TXT_PREFIX = "_url-shortener"


def txt_name(domain: models.Domain) -> str:
    return f"{TXT_PREFIX}.{domain.hostname}"


def txt_value(domain: models.Domain) -> str:
    return f"url-shortener-verify={domain.verification_token}"


def has_txt_record(domain: models.Domain) -> bool:
    """O registro TXT com o token já está publicado?"""
    try:
        answers = dns.resolver.resolve(txt_name(domain), "TXT", lifetime=5)
    except (dns.exception.DNSException, OSError):
        return False
    values = {b"".join(answer.strings).decode(errors="replace") for answer in answers}
    return txt_value(domain) in values
