import json
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from app.database import Base
from app.models import Job, Application, JobRevision
from app.job_workflow import migrate_job_workflow

def test_legacy_migration_preserves_visibility_scores_and_marks_unknown_basis(tmp_path):
    engine=create_engine("sqlite:///"+str(tmp_path/"migration.db"))
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        job=Job(title="Önceki İlan",department="Mühendislik",level="Junior",location="İstanbul",description="Önceki Python uygulaması geliştirme ilanı",skills_json='["Python"]')
        db.add(job);db.flush()
        db.add(Application(job_id=job.id,full_name="Önceki Aday",email="previous@example.com",cv_filename="cv.txt",cv_text="Python geliştirici",score=41,skill_score=50,semantic_score=20))
        db.commit()
    with engine.begin() as conn:
        for field in ("status","version","updated_at"):
            conn.execute(text(f"ALTER TABLE jobs DROP COLUMN {field}"))
        conn.execute(text("ALTER TABLE applications DROP COLUMN job_snapshot_json"))
    migrate_job_workflow(engine);migrate_job_workflow(engine)
    with Session(engine) as db:
        job=db.query(Job).one();item=db.query(Application).one()
        assert job.status=="published" and job.version==1
        assert item.score==41
        basis=json.loads(item.job_snapshot_json)
        assert basis["source"]=="legacy" and basis["skills"]==["Python"]
        assert db.query(JobRevision).count()==1
        assert db.query(JobRevision).one().action=="baseline"
    engine.dispose()
