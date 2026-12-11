from alembic import context
from sqlalchemy import text

from app import models  # noqa: F401  registra as tabelas em Base.metadata
from app.database import Base, engine

# Número qualquer, só para identificar a trava das migrações
LOCK_ID = 7_203_114

if context.is_offline_mode():
    raise SystemExit("O modo --sql não é suportado: rode as migrações com o banco ligado.")

with engine.begin() as connection:
    # Duas instâncias da API podem iniciar juntas: a segunda espera a primeira terminar
    connection.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": LOCK_ID})
    context.configure(connection=connection, target_metadata=Base.metadata)
    context.run_migrations()
