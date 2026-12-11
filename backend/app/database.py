import os
import json
import tempfile
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.engine import make_url
from .runtime import ON_VERCEL,DEPLOYED

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(tempfile.gettempdir()) / "cvdojo" if ON_VERCEL else BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads" if ON_VERCEL else BASE_DIR / "uploads"
SAMPLE_DIR = BASE_DIR / "samples"

for folder in (DATA_DIR, UPLOAD_DIR):
    folder.mkdir(parents=True, exist_ok=True)

def database_url(value,require_persistent=False):
    if not value:
        if require_persistent:raise RuntimeError("Vercel için kalıcı PostgreSQL DATABASE_URL tanımlanmalı.")
        return f"sqlite:///{(DATA_DIR / 'irmap.db').as_posix()}"
    try:
        parsed=make_url(value)
        if parsed.drivername in {"postgres","postgresql"}:parsed=parsed.set(drivername="postgresql+psycopg")
        if require_persistent and parsed.drivername!="postgresql+psycopg":raise ValueError()
        return parsed.render_as_string(hide_password=False)
    except Exception:raise RuntimeError("DATABASE_URL geçersiz veya bu dağıtım için desteklenmiyor.") from None

def configured_database_url():
    value=os.getenv("DATABASE_URL")
    if value is not None or ON_VERCEL:
        return database_url(value,DEPLOYED)
    config=Path(os.getenv("LOCALAPPDATA",str(Path.home()/".local/share")))/"CvDoJo/database.json"
    if config.exists():
        try:
            value=json.loads(config.read_text(encoding="utf-8"))["DATABASE_URL"]
            if not isinstance(value,str) or not value:raise ValueError()
        except Exception:raise RuntimeError("Yerel veritabanı bağlantı ayarı okunamadı.") from None
        return database_url(value,require_persistent=True)
    return database_url(None)

DATABASE_URL = configured_database_url()

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {"connect_timeout":10,"prepare_threshold":None}
pool_options={} if DATABASE_URL.startswith("sqlite") else {"pool_size":2,"max_overflow":0,"pool_timeout":10,"pool_recycle":300}
engine = create_engine(DATABASE_URL, connect_args=connect_args,pool_pre_ping=True,**pool_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def migrate_assessments(bind=None) -> None:
    from sqlalchemy import inspect, text

    target=bind if bind is not None else engine
    inspector = inspect(target)
    if "assessments" not in inspector.get_table_names():
        return
    columns = {column["name"]: column for column in inspector.get_columns("assessments")}
    with target.begin() as connection:
        if "job_id" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN job_id INTEGER"))
        if "candidate_name" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN candidate_name VARCHAR(160) DEFAULT ''"))
        if "candidate_email" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN candidate_email VARCHAR(180) DEFAULT ''"))
        if "self_test" not in columns:
            connection.execute(text("ALTER TABLE assessments ADD COLUMN self_test INTEGER DEFAULT 0"))
    columns = {column["name"]: column for column in inspect(target).get_columns("assessments")}
    if columns["application_id"].get("nullable", True):
        return
    if target.dialect.name=="postgresql":
        with target.begin() as connection:connection.execute(text("ALTER TABLE assessments ALTER COLUMN application_id DROP NOT NULL"))
        return
    with target.begin() as connection:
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
