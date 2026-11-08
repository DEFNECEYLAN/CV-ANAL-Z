from sqlalchemy import create_engine,text
from sqlalchemy.orm import Session
from app.database import Base
from app.models import Job,User,Application
from app.candidate_tracking import migrate_candidate_ownership

def test_migration_links_existing_accounts_once_and_does_not_assign_later_claims(tmp_path):
    engine=create_engine("sqlite:///"+str(tmp_path/"ownership.db"))
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user=User(name="Existing",email="existing@example.com",password_hash="irrelevant",role="candidate")
        job=Job(title="Existing Job",department="Engineering",level="Junior",description="Python services",skills_json='["Python"]')
        db.add_all([user,job]);db.flush();uid=user.id
        for email in ("existing@example.com","later@example.com"):
            db.add(Application(job_id=job.id,email=email,full_name="Existing",cv_filename="cv.txt",cv_text="Existing original CV",score=71))
        db.commit()
    with engine.begin() as connection:
        # Recreate the old table without the new owner column or its FK/index.
        columns=[col[1] for col in connection.execute(text("PRAGMA table_info(applications)")) if col[1]!="candidate_user_id"]
        connection.execute(text("CREATE TABLE applications_legacy AS SELECT "+",".join(columns)+" FROM applications"))
        connection.execute(text("DROP TABLE applications"))
        connection.execute(text("ALTER TABLE applications_legacy RENAME TO applications"))
    migrate_candidate_ownership(engine)
    with Session(engine) as db:
        assert db.query(Application).filter(Application.email=="existing@example.com").one().candidate_user_id==uid
        assert db.query(Application).filter(Application.email=="later@example.com").one().candidate_user_id is None
        db.add(User(name="Later",email="later@example.com",password_hash="irrelevant",role="candidate"));db.commit()
    migrate_candidate_ownership(engine)
    with Session(engine) as db:
        assert db.query(Application).filter(Application.email=="later@example.com").one().candidate_user_id is None
        assert all(row.score==71 for row in db.query(Application).all())
    engine.dispose()
