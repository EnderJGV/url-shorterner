"""CLI do URL Shortener: encurta, lista e mostra os acessos usando uma chave de API.

Configuração (uma vez):  shorten config --url https://encurta.exemplo.com --key us_...
Ou pelas variáveis SHORTEN_URL e SHORTEN_API_KEY.

    shorten https://exemplo.com/pagina-longa --alias promo --tag natal
    shorten list
    shorten stats promo --days 7
"""
import argparse
import json
import os
import sys
import tomllib
from datetime import datetime
from pathlib import Path

import httpx

CONFIG = Path(os.environ.get("SHORTEN_CONFIG", Path.home() / ".config" / "shorten.toml"))


def load_config() -> dict[str, str]:
    data = tomllib.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.exists() else {}
    return {
        "url": os.environ.get("SHORTEN_URL") or data.get("url", ""),
        "key": os.environ.get("SHORTEN_API_KEY") or data.get("key", ""),
    }


def save_config(url: str, key: str) -> None:
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(f'url = {json.dumps(url.rstrip("/"))}\nkey = {json.dumps(key)}\n', encoding="utf-8")
    try:
        CONFIG.chmod(0o600)  # a chave dá acesso aos links do espaço
    except OSError:
        pass


def client_from_config() -> httpx.Client:
    config = load_config()
    if not config["url"] or not config["key"]:
        sys.exit("Configure antes: shorten config --url https://seu-encurtador --key us_...")
    return httpx.Client(base_url=config["url"], headers={"Authorization": f"Bearer {config['key']}"}, timeout=20)


def _check(response: httpx.Response):
    if response.is_success:
        return response.json() if response.content else None
    try:
        detail = response.json().get("detail")
    except ValueError:
        detail = response.text
    if isinstance(detail, list):
        detail = "; ".join(item.get("msg", "").removeprefix("Value error, ") for item in detail)
    sys.exit(f"Erro {response.status_code}: {detail}")


def short_url(base: str, link: dict) -> str:
    return f"https://{link['domain']}/{link['code']}" if link.get("domain") else f"{base.rstrip('/')}/{link['code']}"


def main(argv: list[str] | None = None, client: httpx.Client | None = None) -> None:
    argv = sys.argv[1:] if argv is None else argv
    commands = {"config", "list", "stats"}
    if argv and argv[0] not in commands and not argv[0].startswith("-"):
        argv = ["create", *argv]

    parser = argparse.ArgumentParser(prog="shorten", description="Encurta URLs pelo terminal.")
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create", help="encurta uma URL (o padrão: shorten <url>)")
    create.add_argument("url")
    create.add_argument("--alias", help="final do link, como promo")
    create.add_argument("--expires", help="data de expiração, como 2026-12-31 ou 2026-12-31T18:00")
    create.add_argument("--max-clicks", type=int)
    create.add_argument("--tag", action="append", default=[], help="pode repetir")
    create.add_argument("--json", action="store_true", help="mostra a resposta completa")
    config = sub.add_parser("config", help="salva o endereço e a chave de API")
    config.add_argument("--url", required=True)
    config.add_argument("--key", required=True)
    listing = sub.add_parser("list", help="lista os links do espaço")
    listing.add_argument("--tag")
    stats = sub.add_parser("stats", help="acessos de um link")
    stats.add_argument("code")
    stats.add_argument("--days", type=int, choices=(7, 30, 90), default=30)
    args = parser.parse_args(argv)

    if args.command == "config":
        save_config(args.url, args.key)
        print(f"Configuração salva em {CONFIG}")
        return

    http = client or client_from_config()
    base = str(http.base_url)
    if args.command == "create":
        url = args.url if "://" in args.url else f"https://{args.url}"
        body: dict = {"original_url": url}
        if args.alias:
            body["custom_alias"] = args.alias
        if args.expires:
            moment = datetime.fromisoformat(args.expires if "T" in args.expires else f"{args.expires}T23:59")
            body["expires_at"] = moment.astimezone().isoformat()  # sem fuso: o do computador
        if args.max_clicks:
            body["max_clicks"] = args.max_clicks
        if args.tag:
            body["tags"] = args.tag
        link = _check(http.post("/api/links", json=body))
        print(json.dumps(link, ensure_ascii=False, indent=2) if args.json else short_url(base, link))
    elif args.command == "list":
        links = _check(http.get("/api/links", params={"tag": args.tag} if args.tag else None))
        for link in links:
            print(f"{short_url(base, link):45} {link['clicks']:>7}  {link['status']:9} {link['original_url']}")
    elif args.command == "stats":
        data = _check(http.get(f"/api/links/{args.code}/stats", params={"days": args.days}))
        print(f"Acessos nos últimos {args.days} dias: {data['period_total']} (total: {data['total']})")
        print(f"Visitantes únicos por dia, somados: {data.get('unique_visitors', 0)}")
        for title, key, field in (("Origens", "sources", "source"), ("Países", "countries", "country")):
            rows = [f"{row[field] or '?'} {row['clicks']}" for row in data[key][:5]]
            if rows:
                print(f"{title}: " + ", ".join(rows))


if __name__ == "__main__":
    main()
