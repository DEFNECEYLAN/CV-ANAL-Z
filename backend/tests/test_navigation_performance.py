import os
os.environ["DATABASE_URL"]="sqlite://"
import subprocess
import sys

import pytest
from sqlalchemy import create_engine,event
from sqlalchemy.orm import sessionmaker
from app.database import Base
from app.main import list_applications,recruiter_jobs,stats
from app.models import Job,Application,Assessment

@pytest.fixture
def records():
    engine=create_engine("sqlite://")
    Base.metadata.create_all(engine)
    factory=sessionmaker(engine)
    with factory() as db:
        jobs=[Job(title=f"Job {i}",department="Engineering",level="Junior",location="Istanbul",description="Python SQL services",skills_json='["Python","SQL"]',status="closed" if i==2 else "published") for i in range(3)]
        db.add_all(jobs);db.flush()
        for i in range(24):
            item=Application(job_id=jobs[i%3].id,full_name=f"Candidate {i}",email=f"person{i}@example.com",cv_filename="cv.txt",cv_text="Python SQL experience",score=50+i,skill_score=80,semantic_score=80,stage=["basvuru","sinav","mulakat","elendi"][i%4])
            db.add(item);db.flush();db.add(Assessment(application_id=item.id,job_id=item.job_id,level="Junior",status="submitted",score=70))
        db.commit()
    queries=[]
    def count(conn,cursor,statement,parameters,context,executemany):
        if statement.lstrip().upper().startswith("SELECT"):queries.append(statement)
    event.listen(engine,"before_cursor_execute",count)
    yield factory,queries
    engine.dispose()

def test_application_list_does_not_query_each_candidates_exams(records):
    factory,queries=records
    with factory() as db:data=list_applications({},db)
    assert len(data)==24 and all(item["exam_score"]==70 for item in data)
    assert len(queries)<=2

def test_job_counts_do_not_load_every_application(records):
    factory,queries=records
    with factory() as db:data=recruiter_jobs({},db)
    assert len(data)==3 and all(item["application_count"]==8 for item in data)
    assert len(queries)==1
    assert all("applications.cv_text" not in query for query in queries)

def test_stats_aggregate_without_fetching_cv_documents(records):
    factory,queries=records
    with factory() as db:data=stats({},db)
    assert data["applications"]==24 and data["jobs"]==2 and data["average_score"]==61.5
    assert data["advanced"]==12 and data["by_stage"]["elendi"]==6
    assert len(queries)<=2
    assert all("applications.cv_text" not in query for query in queries)

def test_basic_startup_does_not_import_document_analysis_libraries():
    code="import os,sys;os.environ['DATABASE_URL']='sqlite://';import app.main;assert not {'sklearn','pypdf','docx'}.intersection(sys.modules)"
    result=subprocess.run([sys.executable,"-c",code],capture_output=True,text=True,timeout=45)
    assert result.returncode==0,result.stderr
