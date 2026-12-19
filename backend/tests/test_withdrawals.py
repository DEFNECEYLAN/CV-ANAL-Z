from datetime import datetime,timedelta,timezone
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients
from test_interviews import submitted,booking


def body(stage="basvuru",**changes):
    return {"request_id":str(uuid4()),"expected_stage":stage,"reason":"Kariyer planımdaki değişiklik nedeniyle bu başvuruyu sonlandırmak istiyorum.",**changes}


def test_withdrawal_cancels_pending_activity_preserves_cv_and_is_terminal(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    interview=hr.post(f"/applications/{aid}/interviews",json=booking()).json()
    exam=hr.post(f"/applications/{aid}/exam").json();assert a.post(f"/exams/{exam['id']}/start").status_code==200
    before=hr.get(f"/applications/{aid}").json();request=body("sinav")
    response=a.post(f"/candidate/applications/{aid}/withdraw",json=request);assert response.status_code==200,response.text
    record=response.json();assert record["cancelled_interviews"]==1 and record["cancelled_exams"]==1
    assert a.post(f"/candidate/applications/{aid}/withdraw",json=request).json()==record
    for user in (a,hr):assert user.get(f"/applications/{aid}/withdrawal").json()["withdrawal"]==record
    after=hr.get(f"/applications/{aid}").json();assert after["stage"]=="geri_cekildi"
    for key in ("cv_text","cv_filename","score","skill_score","semantic_score","job_basis","explanation"):
        assert after[key]==before[key]
    assert a.get(f"/candidate/applications?stage=geri_cekildi").json()["items"][0]["id"]==aid
    assert a.get("/candidate/interviews").json()["items"]==[]
    assert hr.get(f"/applications/{aid}/interviews").json()["items"][0]["status"]=="cancelled"
    history=a.get(f"/applications/{aid}/interviews/{interview['id']}/history").json()["items"]
    assert len(history)==2 and history[0]["author_name"]=="Alice" and request["reason"] in history[0]["reason"]
    assert a.get(f"/exams/{exam['id']}").json()["status"]=="cancelled"
    for user in (a,hr):
        for action in ("start","tab","submit"):
            assert user.post(f"/exams/{exam['id']}/{action}",json={"answers":[]}).status_code==409
    assert hr.post(f"/applications/{aid}/exam").status_code==409
    assert hr.post(f"/applications/{aid}/interviews",json=booking()).status_code==409
    assert hr.patch(f"/applications/{aid}/stage",json={"stage":"on_eleme","expected_stage":"sinav","reason":"Yeniden ilerletmek için yeterince uzun gerekçe.","request_id":str(uuid4())}).status_code==409
    timeline=hr.get(f"/applications/{aid}/timeline").json()["items"]
    events=[event for event in timeline if event["to_stage"]=="geri_cekildi"]
    assert len(events)==1 and events[0]["reason"]==request["reason"] and events[0]["author_name"]=="Alice"
    assert hr.get("/stats").json()["by_stage"]["geri_cekildi"]==1
    assert a.post(f"/candidate/applications/{aid}/withdraw",json=body("sinav")).status_code==409


def test_withdrawal_permissions_validation_and_legacy_ownership(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/candidate/applications/{aid}/withdraw"
    assert b.post(url,json=body()).status_code==404
    assert b.get(f"/applications/{aid}/withdrawal").status_code==404
    assert hr.post(url,json=body()).status_code==403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anon:
        assert anon.post(url,json=body()).status_code==401
        assert anon.get(f"/applications/{aid}/withdrawal").status_code==401
    for change in ({"reason":"short"},{"reason":" "*30},{"reason":"x"*2001},{"reason":"Bad reason\x00text"},{"expected_stage":"elendi"},{"candidate_user_id":1}):
        assert a.post(url,json=body(**change)).status_code==422
    assert a.post(url,headers={"Origin":"https://foreign.example"},json=body()).status_code==403
    assert a.post("/candidate/applications/2147483648/withdraw",json=body()).status_code==404
    from app.database import get_db
    from app.models import Application
    gen=app.dependency_overrides[get_db]();db=next(gen);db.get(Application,aid).candidate_user_id=None;db.commit();gen.close()
    assert a.post(url,json=body()).status_code==404


def test_stale_or_rejected_application_is_not_overwritten(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/candidate/applications/{aid}/withdraw"
    changed=hr.patch(f"/applications/{aid}/stage",json={"stage":"on_eleme","expected_stage":"basvuru","reason":"Başvuru ön değerlendirmeye uygun bulundu.","request_id":str(uuid4())});assert changed.status_code==200
    assert a.post(url,json=body()).status_code==409
    assert a.get(f"/applications/{aid}/withdrawal").json()["withdrawal"] is None
    assert a.get(f"/candidate/applications/{aid}").json()["stage"]=="on_eleme"
    assert a.post(url,json=body("on_eleme")).status_code==200
    another=submitted(hr,a)
    hr.patch(f"/applications/{another}/stage",json={"stage":"elendi","expected_stage":"basvuru","reason":"Pozisyonun gereksinimleri ile eşleşmedi.","request_id":str(uuid4())})
    assert a.post(f"/candidate/applications/{another}/withdraw",json=body()).status_code==409
    assert a.get(f"/candidate/applications/{another}").json()["stage"]=="elendi"


def test_completed_exams_past_interviews_and_self_tests_are_preserved(clients):
    hr,a,b=clients;aid=submitted(hr,a);exam=hr.post(f"/applications/{aid}/exam").json()
    a.post(f"/exams/{exam['id']}/start");finished=a.post(f"/exams/{exam['id']}/submit",json={"answers":[]}).json()
    interview=hr.post(f"/applications/{aid}/interviews",json=booking()).json()
    from app.database import get_db
    from app.models import Interview,ExamAnswer
    gen=app.dependency_overrides[get_db]();db=next(gen);past=db.get(Interview,interview["id"]);past.starts_at=datetime.now(timezone.utc).replace(tzinfo=None)-timedelta(days=2);past.ends_at=past.starts_at+timedelta(minutes=45);db.commit();count=db.query(ExamAnswer).count();gen.close()
    jid=a.get(f"/candidate/applications/{aid}").json()["job_id"]
    practice=a.post(f"/jobs/{jid}/exam",json={"full_name":"Alice Candidate","email":"alice@example.com"}).json()
    result=a.post(f"/candidate/applications/{aid}/withdraw",json=body("sinav")).json()
    assert result["cancelled_exams"]==0 and result["cancelled_interviews"]==0
    saved=a.get(f"/exams/{exam['id']}").json();assert saved["status"]=="submitted" and saved["score"]==finished["score"]
    assert hr.get(f"/applications/{aid}/interviews").json()["items"][0]["status"]=="scheduled"
    assert a.post(f"/exams/{practice['id']}/start").status_code==200
    gen=app.dependency_overrides[get_db]();db=next(gen);assert db.query(ExamAnswer).count()==count;gen.close()


def test_database_failure_rolls_back_withdrawal_and_cancellations(clients):
    hr,a,b=clients;aid=submitted(hr,a);exam=hr.post(f"/applications/{aid}/exam").json()
    interview=hr.post(f"/applications/{aid}/interviews",json=booking()).json();request=body("sinav")
    from sqlalchemy import event
    from sqlalchemy.exc import IntegrityError
    from app.models import ApplicationWithdrawal
    def fail(*args):raise IntegrityError("forced write failure",{},Exception("test"))
    event.listen(ApplicationWithdrawal,"before_insert",fail)
    try:assert a.post(f"/candidate/applications/{aid}/withdraw",json=request).status_code==409
    finally:event.remove(ApplicationWithdrawal,"before_insert",fail)
    assert a.get(f"/candidate/applications/{aid}").json()["stage"]=="sinav"
    assert a.get(f"/exams/{exam['id']}").json()["status"]=="ready"
    assert a.get(f"/applications/{aid}/withdrawal").json()["withdrawal"] is None
    assert hr.get(f"/applications/{aid}/interviews").json()["items"][0]["version"]==1
    assert len(a.get(f"/applications/{aid}/interviews/{interview['id']}/history").json()["items"])==1
    assert not any(e["to_stage"]=="geri_cekildi" for e in hr.get(f"/applications/{aid}/timeline").json()["items"])
    assert a.post(f"/candidate/applications/{aid}/withdraw",json=request).status_code==200


@pytest.mark.parametrize("opponent",["retry","stage","exam_submit","interview"])
def test_concurrent_withdrawal_serializes_process_activity(tmp_path,opponent):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base,get_db
    from app.models import User,Job,Application,Assessment,Interview,ApplicationWithdrawal,StageTransition
    from app.security import hash_password
    from app.main import _buckets
    engine=create_engine(f"sqlite:///{(tmp_path/'withdrawals.db').as_posix()}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine);factory=sessionmaker(engine)
    def override():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=override;_buckets.clear()
    try:
        with factory() as db:
            candidate=User(name="Parallel Candidate",email="parallel-withdraw@example.com",role="candidate",password_hash=hash_password("Concurrent-Withdraw-Password!7"))
            hruser=User(name="Parallel Recruiter",email="parallel-withdraw-hr@example.com",role="recruiter",password_hash=hash_password("Concurrent-Withdraw-Password!7"))
            job=Job(title="Backend Developer",department="Engineering",level="Junior",description="Python services",skills_json='["Python"]',status="published")
            db.add_all([candidate,hruser,job]);db.flush()
            application=Application(job_id=job.id,candidate_user_id=candidate.id,full_name=candidate.name,email=candidate.email,cv_filename="cv.txt",cv_text="Python servis geliştirme deneyimi.",stage="sinav")
            db.add(application);db.flush()
            exam=Assessment(application_id=application.id,level="Junior",status="started",started_at=datetime.now(timezone.utc).replace(tzinfo=None),duration_seconds=480)
            start=datetime.now(timezone.utc).replace(tzinfo=None)+timedelta(days=2)
            interview=Interview(application_id=application.id,organizer_id=hruser.id,organizer_name=hruser.name,title="Teknik görüşme",starts_at=start,ends_at=start+timedelta(minutes=45),kind="online",meeting_url="https://meet.example.com/original")
            db.add_all([exam,interview]);db.commit();aid=application.id;eid=exam.id
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as first,TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
            assert first.post("/auth/login",json={"email":"parallel-withdraw@example.com","password":"Concurrent-Withdraw-Password!7"}).status_code==200
            email="parallel-withdraw@example.com" if opponent in {"retry","exam_submit"} else "parallel-withdraw-hr@example.com"
            assert second.post("/auth/login",json={"email":email,"password":"Concurrent-Withdraw-Password!7"}).status_code==200
            request=body("sinav");barrier=Barrier(2)
            def withdraw():
                barrier.wait(timeout=10);return first.post(f"/candidate/applications/{aid}/withdraw",json=request)
            def other():
                barrier.wait(timeout=10)
                if opponent=="retry":return second.post(f"/candidate/applications/{aid}/withdraw",json=request)
                if opponent=="stage":return second.patch(f"/applications/{aid}/stage",json={"expected_stage":"sinav","stage":"mulakat","reason":"Adayın değerlendirme süreci ilerletildi.","request_id":str(uuid4())})
                if opponent=="exam_submit":return second.post(f"/exams/{eid}/submit",json={"answers":[]})
                return second.post(f"/applications/{aid}/interviews",json=booking(starts_at=(datetime.now(timezone.utc)+timedelta(days=4)).isoformat()))
            with ThreadPoolExecutor(max_workers=2) as pool:
                first_result=pool.submit(withdraw);second_result=pool.submit(other);responses=[first_result.result(),second_result.result()]
            assert all(r.status_code in {200,409} for r in responses),[r.text for r in responses]
            if opponent=="retry":assert [r.status_code for r in responses]==[200,200]
            if opponent=="stage":assert sorted(r.status_code for r in responses)==[200,409]
            with factory() as db:
                record=db.query(ApplicationWithdrawal).first();current=db.get(Application,aid)
                if record:
                    assert current.stage=="geri_cekildi"
                    assert db.query(ApplicationWithdrawal).count()==1
                    assert db.query(StageTransition).filter(StageTransition.to_stage=="geri_cekildi").count()==1
                    assert db.query(Interview).filter(Interview.status=="scheduled").count()==0
                    assessment=db.get(Assessment,eid)
                    assert assessment.status in {"submitted","cancelled"}
                    assert (record.cancelled_exams==0)==(assessment.status=="submitted")
                else:
                    assert opponent=="stage" and current.stage=="mulakat"
                    assert db.get(Assessment,eid).status=="started"
                    assert db.query(Interview).filter(Interview.status=="scheduled").count()==1
    finally:
        app.dependency_overrides.clear();engine.dispose()
