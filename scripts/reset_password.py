"""Troca a senha de uma conta e encerra os logins dela.

Uso: uv run scripts/reset_password.py voce@exemplo.com
"""
import sys
from getpass import getpass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from sqlalchemy import delete, select  # noqa: E402

from app.auth import hash_password  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import User, UserSession  # noqa: E402


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("Uso: uv run scripts/reset_password.py voce@exemplo.com")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == sys.argv[1].lower()))
        if user is None:
            sys.exit("Não existe conta com esse e-mail.")
        password = getpass("Nova senha: ")
        if not 8 <= len(password) <= 128:
            sys.exit("A senha precisa ter de 8 a 128 caracteres.")
        if password != getpass("Repita a senha: "):
            sys.exit("As senhas não são iguais.")
        user.password_hash = hash_password(password)
        db.execute(delete(UserSession).where(UserSession.user_id == user.id))
        db.commit()
    print("Senha trocada.")


if __name__ == "__main__":
    main()
