"""Explicit schema setup; never run DDL for every serverless cold start."""
from sqlalchemy import inspect
from .database import Base,migrate_assessments
from . import models  # Register all tables for both CLI and application startup.
from .feature_migrations import migrate_feature_fields
from .candidate_tracking import migrate_candidate_ownership
from .job_workflow import migrate_job_workflow

def initialize_database(engine):
    Base.metadata.create_all(bind=engine)
    migrate_feature_fields(engine)
    migrate_candidate_ownership(engine)
    migrate_job_workflow(engine)
    migrate_assessments(engine)

def require_schema(engine):
    inspector=inspect(engine)
    if set(Base.metadata.tables)-set(inspector.get_table_names()):
        raise RuntimeError("Veritabanı şeması hazır değil. Önce python -m scripts.init_database çalıştırın.")
    for table,columns in {"applications":{"cv_content","cover_letter"},"interviews":{"purpose"},"users":{"email_verified_at","first_name","last_name","birth_date","phone"}}.items():
        if not columns<={c["name"] for c in inspector.get_columns(table)}:
            raise RuntimeError("Veritabanı şeması eski. Önce python -m scripts.init_database çalıştırın.")
