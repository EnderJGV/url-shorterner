"""Escolhe o destino de um acesso: regras por aparelho, sistema, país e idioma, e depois o teste A/B."""
import random
from collections.abc import Callable

from app import models
from app.traffic import device_of, language_of, system_of


def matches(rule: models.LinkRule, visit: dict[str, str | None]) -> bool:
    value = (rule.value or "").lower()
    match rule.kind:
        case "device" | "os" | "country":
            return (visit.get(rule.kind) or "").lower() == value
        case "language":
            language = visit.get("language") or ""
            # "pt" vale para pt, pt-br e pt-pt
            return language == value or language.startswith(value + "-")
    return False


def choose_target(
    link: models.Link,
    user_agent: str,
    accept_language: str | None,
    country: Callable[[], str | None],
    pick: Callable[[], float] = random.random,
) -> str:
    """country é chamada só se houver regra por país: a consulta da região fica de fora quando não precisa."""
    targeted = [rule for rule in link.rules if rule.kind != "ab"]
    if targeted:
        visit = {"device": device_of(user_agent), "os": system_of(user_agent), "language": language_of(accept_language)}
        if any(rule.kind == "country" for rule in targeted):
            visit["country"] = country()
        for rule in targeted:
            if matches(rule, visit):
                return rule.url

    variants = [rule for rule in link.rules if rule.kind == "ab"]
    roll = pick() * 100
    for variant in variants:
        if roll < variant.weight:
            return variant.url
        roll -= variant.weight
    return link.original_url
