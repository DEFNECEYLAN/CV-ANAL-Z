import pytest
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable
from app.database import Base, database_url, get_db, configured_database_url
from app.schema import initialize_database, require_schema
from app.main import app
from app.models import Application
from test_security import clients, job, CV_CONTENT
from test_business_features import upload, draft_body
from uuid import uuid4


def test_local_shared_database_setting_does_not_override_ci_or_vercel(tmp_path,monkeypatch):
    from app import database
    import json
    monkeypatch.setenv("LOCALAPPDATA",str(tmp_path))
    monkeypatch.setattr(database,"ON_VERCEL",False)
    monkeypatch.setattr(database,"DEPLOYED",False)
    monkeypatch.delenv("DATABASE_URL",raising=False)
    config=tmp_path/"CvDoJo/database.json"
    config.parent.mkdir()
    config.write_text(json.dumps({"DATABASE_URL":"postgresql://user:secret@db.example/cv?sslmode=require"}))
    assert configured_database_url().startswith("postgresql+psycopg://")
    monkeypatch.setenv("DATABASE_URL","sqlite://")
    assert configured_database_url()=="sqlite://"
    monkeypatch.delenv("DATABASE_URL")
    monkeypatch.setattr(database,"ON_VERCEL",True)
    monkeypatch.setattr(database,"DEPLOYED",True)
    with pytest.raises(RuntimeError):configured_database_url()
    monkeypatch.setattr(database,"ON_VERCEL",False)
    monkeypatch.setattr(database,"DEPLOYED",False)
    config.write_text('broken secret connection')
    with pytest.raises(RuntimeError) as result:configured_database_url()
    assert 'secret' not in str(result.value)


def test_cloud_database_is_required_and_provider_urls_use_psycopg():
    for scheme in ("postgres", "postgresql", "postgresql+psycopg"):
        assert database_url(f"{scheme}://user:secret@db.example/cv?sslmode=require", True) == "postgresql+psycopg://user:secret@db.example/cv?sslmode=require"
    for invalid in (None, "sqlite:///secret.db", "not-a-url", "mysql://user:secret@db.example/cv"):
        with pytest.raises(RuntimeError) as result:
            database_url(invalid, True)
        assert "secret" not in str(result.value)


def test_explicit_schema_setup_is_idempotent_and_keeps_database_empty(tmp_path):
    engine=create_engine(f"sqlite:///{tmp_path / 'setup.db'}")
    with pytest.raises(RuntimeError):require_schema(engine)
    initialize_database(engine)
    initialize_database(engine)
    require_schema(engine)
    assert "cv_content" in {c["name"] for c in inspect(engine).get_columns("applications")}
    with engine.connect() as connection:
        for table in Base.metadata.sorted_tables:
            assert connection.execute(select(table)).first() is None
    assert "BYTEA" in str(CreateTable(Application.__table__).compile(dialect=postgresql.dialect()))
    engine.dispose()


@pytest.mark.parametrize("missing_table,missing_column", [(None,None),("notifications",None),(None,("users","phone"))])
def test_postgres_startup_checks_all_tables_and_required_columns_in_one_read(missing_table,missing_column):
    from contextlib import contextmanager
    from types import SimpleNamespace
    rows=[(table.name,column.name) for table in Base.metadata.sorted_tables for column in table.columns
          if table.name!=missing_table and (table.name,column.name)!=missing_column]
    queries=[]
    class Connection:
        def execute(self,query):
            queries.append(str(query))
            return iter(rows)
    @contextmanager
    def connect():
        yield Connection()
    engine=SimpleNamespace(dialect=SimpleNamespace(name="postgresql"),connect=connect)
    if missing_table or missing_column:
        with pytest.raises(RuntimeError):require_schema(engine)
    else:require_schema(engine)
    assert len(queries)==1
    assert "current_schema()" in queries[0] and "BASE TABLE" in queries[0]


def test_application_original_survives_source_cv_deletion_without_json_exposure(clients):
    hr, candidate, _=clients
    jid=job(hr)
    direct=candidate.post("/applications", data={"job_id":jid,"job_version":2,"full_name":"Alice","email":"alice@example.com"}, files={"cv":("cv.txt",CV_CONTENT.encode(),"text/plain")})
    assert direct.status_code==200,direct.text
    cv_id=upload(candidate)
    saved=candidate.put(f"/candidate/jobs/{jid}/draft",json=draft_body(cv_id)).json()
    sent=candidate.post(f"/candidate/drafts/{saved['id']}/submit",json={"request_id":str(uuid4()),"expected_version":1,"job_version":2})
    assert sent.status_code==200,sent.text
    download=candidate.get(f"/candidate/cvs/{cv_id}/download")
    assert download.content==CV_CONTENT.encode()
    assert download.headers["cache-control"]=="no-store"
    assert candidate.delete(f"/candidate/cvs/{cv_id}").status_code==200
    gen=app.dependency_overrides[get_db]();db=next(gen)
    try:
        for response in (direct,sent):
            row=db.get(Application,response.json()["id"])
            assert "cv_content" in inspect(row).unloaded
            assert row.cv_content==CV_CONTENT.encode()
            assert "cv_content" not in response.json()
    finally:gen.close()
