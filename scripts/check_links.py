"""Pausa os links ativos cujo destino entrou na lista de bloqueio ou foi marcado pelo Google Safe Browsing.

Uso: uv run scripts/check_links.py [--dry-run]
Rode uma vez por dia (veja docs/deploy.md). Com --dry-run, só mostra o que seria pausado.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from app.database import SessionLocal  # noqa: E402
from app.safety import find_unsafe_links  # noqa: E402


def main() -> None:
    dry_run = "--dry-run" in sys.argv[1:]
    with SessionLocal() as db:
        unsafe = find_unsafe_links(db)
        for link, reason in unsafe:
            print(f"{'Seria pausado' if dry_run else 'Pausado'}: /{link.code} -> {link.original_url} ({reason})")
            link.is_active = False
        if not dry_run:
            db.commit()
    print(f"{len(unsafe)} link(s) com destino perigoso." if unsafe else "Nenhum link com destino perigoso.")


if __name__ == "__main__":
    main()
