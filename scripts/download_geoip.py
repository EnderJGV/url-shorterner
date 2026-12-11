"""Baixa a base gratuita usada para descobrir a região dos acessos.

Uso: uv run scripts/download_geoip.py

Sem configuração, usa a DB-IP City Lite (https://db-ip.com, licença CC BY 4.0). Com MAXMIND_ACCOUNT_ID e
MAXMIND_LICENSE_KEY no .env, usa a GeoLite2 City (https://www.maxmind.com). Rode uma vez por mês para atualizar.
"""
import base64
import gzip
import shutil
import sys
import tarfile
from collections.abc import Callable
from datetime import date, timedelta
from pathlib import Path
from typing import BinaryIO
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from app.config import settings  # noqa: E402

DBIP_URL = "https://download.db-ip.com/free/dbip-city-lite-{:%Y-%m}.mmdb.gz"
MAXMIND_URL = "https://download.maxmind.com/geoip/databases/GeoLite2-City/download?suffix=tar.gz"

Extract = Callable[[BinaryIO, BinaryIO], None]


def extract_gzip(source: BinaryIO, output: BinaryIO) -> None:
    with gzip.GzipFile(fileobj=source) as content:
        shutil.copyfileobj(content, output, 1024 * 1024)


def extract_mmdb(source: BinaryIO, output: BinaryIO) -> None:
    """Copia só o arquivo .mmdb do pacote, sem extrair os outros para o disco."""
    with tarfile.open(fileobj=source, mode="r|gz") as package:
        for member in package:
            if member.isfile() and member.name.endswith(".mmdb"):
                shutil.copyfileobj(package.extractfile(member), output, 1024 * 1024)
                return
    raise OSError("o pacote não tem a base")


def download(request: Request, target: Path, extract: Extract) -> None:
    request.add_header("User-Agent", "geoip-downloader")
    partial = target.with_name(target.name + ".part")
    try:
        with urlopen(request, timeout=60) as response, partial.open("wb") as output:
            extract(response, output)
        partial.replace(target)  # só troca a base atual se o download terminou
    finally:
        partial.unlink(missing_ok=True)


def download_maxmind(target: Path) -> None:
    request = Request(MAXMIND_URL)
    key = f"{settings.maxmind_account_id}:{settings.maxmind_license_key.get_secret_value()}"
    # "unredirected": o download redireciona para outro domínio, que não deve receber a chave
    request.add_unredirected_header("Authorization", f"Basic {base64.b64encode(key.encode()).decode()}")
    try:
        download(request, target, extract_mmdb)
    except HTTPError as error:
        if error.code in (401, 403):
            sys.exit("A MaxMind recusou o acesso. Confira MAXMIND_ACCOUNT_ID e MAXMIND_LICENSE_KEY no .env.")
        raise


def download_dbip(target: Path) -> None:
    this_month = date.today().replace(day=1)
    last_month = (this_month - timedelta(days=1)).replace(day=1)
    try:
        download(Request(DBIP_URL.format(this_month)), target, extract_gzip)
    except HTTPError as error:
        if error.code != 404:
            raise
        download(Request(DBIP_URL.format(last_month)), target, extract_gzip)  # a do mês ainda não saiu


def main() -> None:
    target = settings.geoip_file
    target.parent.mkdir(parents=True, exist_ok=True)
    use_maxmind = bool(settings.maxmind_account_id and settings.maxmind_license_key.get_secret_value())

    print(f"Baixando a base de regiões da {'MaxMind' if use_maxmind else 'DB-IP'} (cerca de 60 MB)...")
    try:
        (download_maxmind if use_maxmind else download_dbip)(target)
    except PermissionError:
        sys.exit(f"Não foi possível gravar {target}. Pare a API e tente de novo.")
    except (OSError, EOFError, tarfile.TarError) as error:
        sys.exit(f"Não foi possível baixar a base: {error}")
    print(f"Pronto: {target}\nReinicie a API para usar a nova base.")


if __name__ == "__main__":
    main()
