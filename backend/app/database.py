import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = BASE_DIR / "uploads"
SAMPLE_DIR = BASE_DIR / "samples"

for folder in (DATA_DIR, UPLOAD_DIR, SAMPLE_DIR):
    folder.mkdir(parents=True, exist_ok=True)

# Bitirme 1 geliştirme ortamı SQLite kullanır; kurulum gerektirmez.
# Şartnamedeki üretim hedefi PostgreSQL + pgvector'tür:
# DATABASE_URL=postgresql+psycopg://kullanici:sifre@localhost:5432/irmap
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(DATA_DIR / 'irmap.db').as_posix()}")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def migrate_assessments() -> None:
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "assessments" not in inspector.get_table_names():
        return
    columns = {column["name"]: column for column in inspector.get_columns("assessments")}
    with engine.begin() as connection:
        if "job_id" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN job_id INTEGER"))
        if "candidate_name" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN candidate_name VARCHAR(160) DEFAULT ''"))
        if "candidate_email" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN candidate_email VARCHAR(180) DEFAULT ''"))
        if "self_test" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN self_test INTEGER DEFAULT 0"))
    columns = {column["name"]: column for column in inspect(engine).get_columns("assessments")}
    if columns["application_id"].get("nullable", True):
        return
    with engine.begin() as connection:
        connection.execute(text("PRAGMA foreign_keys=OFF"))
        connection.execute(
            text(
                """
                CREATE TABLE assessments_new (
                    id INTEGER PRIMARY KEY,
                    application_id INTEGER,
                    job_id INTEGER,
                    candidate_name VARCHAR(160) DEFAULT '',
                    candidate_email VARCHAR(180) DEFAULT '',
                    self_test INTEGER DEFAULT 0,
                    level VARCHAR(40),
                    duration_seconds INTEGER,
                    status VARCHAR(20),
                    tab_switches INTEGER,
                    overtime INTEGER,
                    score FLOAT,
                    started_at DATETIME,
                    submitted_at DATETIME
                )
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO assessments_new (
                    id, application_id, job_id, candidate_name, candidate_email, self_test,
                    level, duration_seconds, status, tab_switches, overtime, score, started_at, submitted_at
                )
                SELECT
                    id, application_id, job_id, COALESCE(candidate_name, ''), COALESCE(candidate_email, ''),
                    COALESCE(self_test, 0), level, duration_seconds, status, tab_switches, overtime, score,
                    started_at, submitted_at
                FROM assessments
                """
            )
        )
        connection.execute(text("DROP TABLE assessments"))
        connection.execute(text("ALTER TABLE assessments_new RENAME TO assessments"))
        connection.execute(text("PRAGMA foreign_keys=ON"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
