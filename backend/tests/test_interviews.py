import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients, job, CV_CONTENT


def submitted(hr, candidate):
    jid=job(hr)
    email=candidate.get("/auth/me").json()["email"]
    response=candidate.post("/applications",data={"job_id":jid,"job_version":2,"full_name":"Görüşme Adayı","email":email},files={"cv":("cv.txt",CV_CONTENT.encode(),"text/plain")})
    assert response.status_code==200,response.text
    return response.json()["id"]


def booking(**overrides):
    start=(datetime.now(timezone.utc)+timedelta(days=2)).replace(second=0,microsecond=0)
    return {"request_id":str(uuid4()),"title":"Teknik görüşme","starts_at":start.isoformat(),"duration_minutes":45,
            "kind":"online","meeting_url":"https://meet.example.com/technical","instructions":"API projenizi anlatmaya hazırlanın.",**overrides}


def test_schedule_share_reschedule_cancel_and_idempotency(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/applications/{aid}/interviews"
    body=booking();response=hr.post(url,json=body);assert response.status_code==200,response.text
    event=response.json();iid=event["id"]
    assert event["status"]=="scheduled" and event["version"]==1
    assert hr.post(url,json=body).json()["id"]==iid
    assert len(hr.get(url).json()["items"])==1
    assert a.get(url).json()["items"][0]["instructions"]==body["instructions"]
    assert a.get("/candidate/interviews").json()["items"][0]["id"]==iid
    assert b.get("/candidate/interviews").json()["items"]==[]
    moved={**body,"request_id":str(uuid4()),"expected_version":1,"reason":"Görüşmeci uygunluğu nedeniyle tarih bir gün ileri alındı.","starts_at":(datetime.fromisoformat(body["starts_at"])+timedelta(days=1)).isoformat(),"kind":"onsite","meeting_url":"","location":"İstanbul ofisi, 3. kat"}
    updated=hr.patch(f"{url}/{iid}",json=moved);assert updated.status_code==200,updated.text
    assert updated.json()["version"]==2
    assert hr.patch(f"{url}/{iid}",json=moved).status_code==200
    assert hr.patch(f"{url}/{iid}",json={**moved,"request_id":str(uuid4())}).status_code==409
    assert a.get(url).json()["items"][0]["location"]==moved["location"]
    cancellation={"request_id":str(uuid4()),"expected_version":2,"reason":"Aday ile görüşülerek bu oturumun iptaline karar verildi."}
    cancelled=hr.post(f"{url}/{iid}/cancel",json=cancellation);assert cancelled.status_code==200,cancelled.text
    assert cancelled.json()["status"]=="cancelled" and cancelled.json()["version"]==3
    assert hr.post(f"{url}/{iid}/cancel",json=cancellation).status_code==200
    assert hr.patch(f"{url}/{iid}",json={**moved,"request_id":str(uuid4()),"expected_version":3}).status_code==409
    assert a.get("/candidate/interviews").json()["items"]==[]
    assert a.get("/candidate/interviews?view=cancelled").json()["items"][0]["id"]==iid
    history=a.get(f"{url}/{iid}/history").json()["items"]
    assert [e["action"] for e in history]==["cancelled","updated","scheduled"]
    assert history[1]["before"]["meeting_url"]==body["meeting_url"]
    assert history[1]["after"]["location"]==moved["location"]
    assert history[0]["reason"]==cancellation["reason"]
    assert "payload_json" not in json.dumps(history) and "author_id" not in json.dumps(history)
    assert a.get(f"/candidate/applications/{aid}").json()["stage"]=="basvuru"


def test_interview_permissions_input_and_history_ownership(clients):
    hr,a,b=clients;aid=submitted(hr,a);other=submitted(hr,b);url=f"/applications/{aid}/interviews";body=booking()
    event=hr.post(url,json=body).json();iid=event["id"]
    for candidate in (a,b):
        assert candidate.post(url,json=booking()).status_code==403
        assert candidate.patch(f"{url}/{iid}",json={**booking(),"expected_version":1,"reason":"Yeterince uzun gerekçe."}).status_code==403
        assert candidate.post(f"{url}/{iid}/cancel",json={"request_id":str(uuid4()),"expected_version":1,"reason":"Yeterince uzun gerekçe."}).status_code==403
    assert b.get(url).status_code==404
    assert b.get(f"{url}/{iid}/history").status_code==404
    assert a.get(f"/applications/{other}/interviews/{iid}/history").status_code==404
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anon:
        assert anon.get(url).status_code==401
        assert anon.get("/candidate/interviews").status_code==401
        assert anon.post(url,json=body).status_code==401
    assert hr.get("/candidate/interviews").status_code==403
    invalid=[{"starts_at":"2026-01-02T12:00:00"},{"starts_at":"2020-01-02T12:00:00Z"},
             {"starts_at":(datetime.now(timezone.utc)+timedelta(days=367)).isoformat()},
             {"duration_minutes":True},{"duration_minutes":14},{"duration_minutes":241},
             {"meeting_url":"javascript:alert(1)"},{"meeting_url":"http://example.com"},
             {"meeting_url":"https://user:pass@example.com"},{"meeting_url":""},
             {"kind":"onsite","location":"","meeting_url":""},{"title":"  "},{"unexpected":1}]
    for overrides in invalid:
        result=hr.post(url,json={**booking(),**overrides})
        assert result.status_code==422,(overrides,result.text)
    assert hr.post(url,json={**body,"title":"Farklı başlık"}).status_code==409
    assert hr.get(f"{url}/{iid}/history?limit=0").status_code==422
    assert hr.post("/applications/2147483648/interviews",json=booking()).status_code==404


def test_interview_conflicts_candidate_and_organizer_across_applications(clients):
    hr,a,b=clients;aid=submitted(hr,a);aid2=submitted(hr,a);bid=submitted(hr,b)
    body=booking();first=hr.post(f"/applications/{aid}/interviews",json=body);assert first.status_code==200
    # Same organizer cannot meet a different candidate concurrently.
    assert hr.post(f"/applications/{bid}/interviews",json={**body,"request_id":str(uuid4())}).status_code==409
    # Even a different organizer cannot book the candidate through another application.
    from app.database import get_db
    from app.models import User
    from app.security import hash_password
    generator=app.dependency_overrides[get_db]()
    db=next(generator)
    db.add(User(name="İkinci İK",email="second-hr@example.com",role="recruiter",password_hash=hash_password("Another-Strong-HR-Password!7")));db.commit()
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
        assert second.post("/auth/login",json={"email":"second-hr@example.com","password":"Another-Strong-HR-Password!7"}).status_code==200
        assert second.post(f"/applications/{aid2}/interviews",json={**body,"request_id":str(uuid4())}).status_code==409
        assert second.post(f"/applications/{bid}/interviews",json={**body,"request_id":str(uuid4())}).status_code==200
    generator.close()
    adjacent={**body,"request_id":str(uuid4()),"starts_at":first.json()["ends_at"]}
    assert hr.post(f"/applications/{aid}/interviews",json=adjacent).status_code==200
    cancelled=hr.post(f"/applications/{aid}/interviews/{first.json()['id']}/cancel",json={"request_id":str(uuid4()),"expected_version":1,"reason":"Takvim çakışması çözülerek oturum iptal edildi."})
    assert cancelled.status_code==200
    assert hr.post(f"/applications/{aid}/interviews",json={**body,"request_id":str(uuid4())}).status_code==200


def test_interview_pagination_and_past_records_are_immutable(clients):
    hr,a,b=clients;aid=submitted(hr,a);base=booking();url=f"/applications/{aid}/interviews"
    ids=[]
    for day in range(3):
        body={**base,"request_id":str(uuid4()),"starts_at":(datetime.fromisoformat(base["starts_at"])+timedelta(days=day)).isoformat()}
        ids.append(hr.post(url,json=body).json()["id"])
    first=a.get(url+"?limit=2").json();second=a.get(url+f"?limit=2&before_id={first['next_cursor']}").json()
    assert [i["id"] for i in first["items"]+second["items"]]==ids[::-1]
    upcoming=a.get("/candidate/interviews?limit=2").json()
    assert [i["id"] for i in upcoming["items"]]==ids[:2] and upcoming["next_offset"]==2
    assert a.get("/candidate/interviews?offset=2").json()["items"][0]["id"]==ids[2]
    from app.database import get_db
    from app.models import Interview
    generator=app.dependency_overrides[get_db]();db=next(generator);past=db.get(Interview,ids[0]);past.starts_at=datetime.now(timezone.utc).replace(tzinfo=None)-timedelta(days=2);past.ends_at=past.starts_at+timedelta(minutes=45);db.commit();generator.close()
    assert a.get("/candidate/interviews?view=past").json()["items"][0]["id"]==ids[0]
    assert hr.post(f"{url}/{ids[0]}/cancel",json={"request_id":str(uuid4()),"expected_version":1,"reason":"Sona ermiş görüşme için iptal denemesi."}).status_code==409


def test_simultaneous_bookings_cannot_double_book_a_candidate(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base,get_db
    from app.models import User,Job,Application
    from app.security import hash_password
    from app.main import _buckets
    engine=create_engine(f"sqlite:///{(tmp_path/'interviews.db').as_posix()}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine);factory=sessionmaker(engine)
    def override():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=override;_buckets.clear()
    try:
        with factory() as db:
            candidate=User(name="Concurrent Candidate",email="parallel-candidate@example.com",role="candidate",password_hash=hash_password("Concurrent-Candidate-Password!7"))
            hrs=[User(name=f"HR {i}",email=f"parallel-hr-{i}@example.com",role="recruiter",password_hash=hash_password("Concurrent-Recruiter-Password!7")) for i in range(2)]
            job=Job(title="Backend Developer",department="Engineering",level="Junior",description="Backend development",skills_json='["Python"]',status="published")
            db.add_all([candidate,*hrs,job]);db.flush()
            applications=[Application(job_id=job.id,candidate_user_id=candidate.id,full_name=candidate.name,email=candidate.email,cv_filename="cv.txt",cv_text=CV_CONTENT) for _ in range(2)]
            db.add_all(applications);db.commit();ids=[a.id for a in applications]
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as first,TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
            for i,client in enumerate((first,second)):
                assert client.post("/auth/login",json={"email":f"parallel-hr-{i}@example.com","password":"Concurrent-Recruiter-Password!7"}).status_code==200
            barrier=Barrier(2);body=booking()
            def reserve(pair):
                client,application_id=pair;barrier.wait(timeout=10)
                return client.post(f"/applications/{application_id}/interviews",json={**body,"request_id":str(uuid4())}).status_code
            with ThreadPoolExecutor(max_workers=2) as pool:
                results=list(pool.map(reserve,[(first,ids[0]),(second,ids[1])]))
            assert sorted(results)==[200,409]
            from app.models import Interview,InterviewRevision
            with factory() as db:
                assert db.query(Interview).count()==1
                assert db.query(InterviewRevision).count()==1
    finally:
        app.dependency_overrides.clear();engine.dispose()
