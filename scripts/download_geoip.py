"""Baixa a base gratuita DB-IP City Lite, usada para descobrir a região dos acessos.

Uso: uv run scripts/download_geoip.py
Dados de https://db-ip.com, licença CC BY 4.0. Rode uma vez por mês para atualizar.
"""
import gzip
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from app.config import settings  # noqa: E402

URL = "https://download.db-ip.com/free/dbip-city-lite-{:%Y-%m}.mmdb.gz"


def download(month: date, target: Path) -> None:
    request = Request(URL.format(month), headers={"User-Agent": "geoip-downloader"})
    partial = target.with_name(target.name + ".part")
    try:
        with (
            urlopen(request, timeout=60) as response,
            gzip.GzipFile(fileobj=response) as source,
            partial.open("wb") as output,
        ):
            shutil.copyfileobj(source, output, 1024 * 1024)
        partial.replace(target)  # só troca a base atual se o download terminou
    finally:
        partial.unlink(missing_ok=True)


def main() -> None:
    target = settings.geoip_file
    target.parent.mkdir(parents=True, exist_ok=True)
    this_month = date.today().replace(day=1)
    last_month = (this_month - timedelta(days=1)).replace(day=1)

    print("Baixando a base de regiões (cerca de 60 MB)...")
    try:
        try:
            download(this_month, target)
        except HTTPError as error:
            if error.code != 404:
                raise
            download(last_month, target)  # a base do mês ainda não saiu
    except PermissionError:
        sys.exit(f"Não foi possível gravar {target}. Pare a API e tente de novo.")
    except (OSError, EOFError) as error:
        sys.exit(f"Não foi possível baixar a base: {error}")
    print(f"Pronto: {target}\nReinicie a API para usar a nova base.")


if __name__ == "__main__":
    main()
