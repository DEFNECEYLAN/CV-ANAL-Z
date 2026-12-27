"""Explicit schema setup; never run DDL for every serverless cold start."""
from sqlalchemy import inspect,text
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
    required={"applications":{"cv_content","cover_letter"},"interviews":{"purpose"},"users":{"email_verified_at","first_name","last_name","birth_date","phone"}}
    if engine.dialect.name=="postgresql":
        # A single read-only catalog query replaces repeated reflection round trips
        # on serverless startup. Keep the same table and required-column checks.
        with engine.connect() as connection:
            rows=connection.execute(text("""
                SELECT c.table_name,c.column_name
                FROM information_schema.columns c
                JOIN information_schema.tables t
                  ON t.table_schema=c.table_schema AND t.table_name=c.table_name
                WHERE c.table_schema=current_schema() AND t.table_type='BASE TABLE'
            """))
            columns={}
            for table,column in rows:
                columns.setdefault(table,set()).add(column)
    else:
        inspector=inspect(engine)
        columns={table:set() for table in inspector.get_table_names()}
        for table in required.keys()&columns.keys():
            columns[table]={c["name"] for c in inspector.get_columns(table)}
    if set(Base.metadata.tables)-columns.keys():
        raise RuntimeError("Veritabanı şeması hazır değil. Önce python -m scripts.init_database çalıştırın.")
    for table,expected in required.items():
        if not expected<=columns[table]:
            raise RuntimeError("Veritabanı şeması eski. Önce python -m scripts.init_database çalıştırın.")
