import json
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients,job,draft_job,edit_job_api
from test_interviews import submitted


def test_saved_jobs_are_owned_idempotent_and_do_not_create_applications(clients):
    hr,a,b=clients;jid=job(hr);url=f"/candidate/saved-jobs/{jid}"
    assert a.get("/candidate/saved-jobs").json()["total_count"]==0
    assert a.get("/candidate/saved-jobs/ids").json()["job_ids"]==[]
    result=a.put(url);assert result.status_code==200,result.text
    saved=result.json();assert saved["job_id"]==jid and saved["application"] is None
    assert saved["availability"]=="published" and saved["saved_version"]==2
    assert a.put(url).json()["id"]==saved["id"]
    assert a.get("/candidate/saved-jobs/ids").json()["job_ids"]==[jid]
    assert b.get("/candidate/saved-jobs").json()["items"]==[]
    # Deleting a job another candidate saved affects only the caller's list.
    assert b.delete(url).status_code==200
    assert a.get("/candidate/saved-jobs").json()["total_count"]==1
    assert b.put(url).status_code==200
    assert a.delete(url).status_code==200 and a.delete(url).status_code==200
    assert a.get("/candidate/saved-jobs").json()["items"]==[]
    assert b.get("/candidate/saved-jobs").json()["total_count"]==1
    assert hr.get("/applications").json()==[]


def test_saved_closed_or_draft_job_never_exposes_later_private_edits(clients):
    hr,a,b=clients;jid=job(hr);url=f"/candidate/saved-jobs/{jid}";original=a.put(url).json()["job"]
    current=next(item for item in hr.get("/recruiter/jobs").json() if item["id"]==jid)
    closed=edit_job_api(hr,current,status="closed",title="Kurum içi kapanış başlığı",description="Adaylara yayımlanmamış işe alım planı.")[0].json()
    result=a.get("/candidate/saved-jobs").json()["items"][0]
    assert result["availability"]=="closed" and result["job"]==original
    assert "Kurum içi" not in json.dumps(result,ensure_ascii=False)
    assert a.put(url).status_code==200
    assert b.put(url).status_code==409
    # Defend against an imported/admin-restored draft; the normal workflow does
    # not allow a published job to return to draft.
    from app.database import get_db
    from app.models import Job
    gen=app.dependency_overrides[get_db]();db=next(gen)
    row=db.get(Job,jid);row.status="draft";row.description="Gizli taslak ayrıntıları.";row.version+=1
    db.commit();gen.close()
    draft=next(item for item in hr.get("/recruiter/jobs").json() if item["id"]==jid)
    unavailable=a.get("/candidate/saved-jobs?view=unavailable").json()["items"][0]
    assert unavailable["availability"]=="unavailable" and unavailable["job"]==original
    assert "Gizli" not in json.dumps(unavailable,ensure_ascii=False)
    opened=edit_job_api(hr,draft,status="published",title="Güncel Backend Pozisyonu",description="Python ve SQL ile güncel backend servisleri geliştirin.")[0].json()
    visible=a.get("/candidate/saved-jobs").json()["items"][0]
    assert visible["job"]["title"]==opened["title"] and visible["updated_since_saved"] is True
    assert visible["job"]["version"]==opened["version"] and visible["saved_version"]==2
    assert a.get("/candidate/saved-jobs?view=unavailable").json()["items"]==[]


def test_saved_jobs_application_status_uses_candidate_id_not_email(clients):
    hr,a,b=clients;aid=submitted(hr,a);application=a.get(f"/candidate/applications/{aid}").json();jid=application["job_id"]
    assert a.put(f"/candidate/saved-jobs/{jid}").status_code==200
    assert b.put(f"/candidate/saved-jobs/{jid}").status_code==200
    own=a.get("/candidate/saved-jobs?view=applied").json()["items"][0]
    assert own["application"]["id"]==aid and own["application"]["stage"]=="basvuru"
    assert a.get("/candidate/saved-jobs?view=not_applied").json()["items"]==[]
    assert b.get("/candidate/saved-jobs?view=applied").json()["items"]==[]
    assert b.get("/candidate/saved-jobs?view=not_applied").json()["items"][0]["application"] is None
    assert a.delete(f"/candidate/saved-jobs/{jid}").status_code==200
    assert a.get(f"/candidate/applications/{aid}").status_code==200


def test_saved_job_permissions_validation_and_quota(clients,monkeypatch):
    hr,a,b=clients;jid=job(hr);url=f"/candidate/saved-jobs/{jid}"
    for path in ("/candidate/saved-jobs","/candidate/saved-jobs/ids"):
        assert hr.get(path).status_code==403
        with TestClient(app) as anon:assert anon.get(path).status_code==401
    for method in ("put","delete"):
        assert getattr(hr,method)(url).status_code==403
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anon:assert getattr(anon,method)(url).status_code==401
        assert getattr(a,method)(url,headers={"Origin":"https://attacker.example"}).status_code==403
        assert getattr(a,method)("/candidate/saved-jobs/2147483648").status_code==404
    assert a.put("/candidate/saved-jobs/2147483647").status_code==404
    draft,_=draft_job(hr)
    assert a.put(f"/candidate/saved-jobs/{draft['id']}").status_code==409
    assert a.get("/candidate/saved-jobs?view=private").status_code==422
    assert a.get("/candidate/saved-jobs?limit=51").status_code==422
    assert a.get("/candidate/saved-jobs?before_id=-1").status_code==422
    monkeypatch.setattr("app.saved_jobs.MAX_ITEMS",1)
    assert a.put(url).status_code==200 and a.put(url).status_code==200
    second=job(hr)
    assert a.put(f"/candidate/saved-jobs/{second}").status_code==409
    assert b.put(f"/candidate/saved-jobs/{second}").status_code==200
    assert a.delete(url).status_code==200
    assert a.put(f"/candidate/saved-jobs/{second}").status_code==200


def test_saved_job_cursor_pagination_does_not_mix_owners(clients):
    hr,a,b=clients;ids=[]
    for _ in range(4):
        jid=job(hr);saved=a.put(f"/candidate/saved-jobs/{jid}").json();ids.append(saved["id"])
        b.put(f"/candidate/saved-jobs/{jid}")
    first=a.get("/candidate/saved-jobs?limit=2").json()
    second=a.get(f"/candidate/saved-jobs?limit=2&before_id={first['next_cursor']}").json()
    assert [item["id"] for item in first["items"]+second["items"]]==ids[::-1]
    assert second["next_cursor"] is None and first["total_count"]==4


def test_concurrent_saved_jobs_are_unique_and_cannot_exceed_quota(tmp_path,monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base,get_db
    from app.models import User,Job,SavedJob
    from app.security import hash_password
    from app.main import _buckets
    engine=create_engine(f"sqlite:///{(tmp_path/'saved-jobs.db').as_posix()}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine);factory=sessionmaker(engine)
    def override():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=override;_buckets.clear();monkeypatch.setattr("app.saved_jobs.MAX_ITEMS",1)
    try:
        with factory() as db:
            db.add(User(name="Parallel Candidate",email="parallel-saved@example.com",role="candidate",password_hash=hash_password("Concurrent-Saved-Password!7")))
            jobs=[Job(title=f"Backend Role {i}",department="Engineering",level="Junior",description="Python backend services",skills_json='["Python"]',status="published") for i in range(2)]
            db.add_all(jobs);db.commit();ids=[item.id for item in jobs]
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as first,TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
            for client in (first,second):assert client.post("/auth/login",json={"email":"parallel-saved@example.com","password":"Concurrent-Saved-Password!7"}).status_code==200
            barrier=Barrier(2)
            def save(pair):
                client,jid=pair;barrier.wait(timeout=10);return client.put(f"/candidate/saved-jobs/{jid}")
            with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(save,[(first,ids[0]),(second,ids[0])]))
            assert [r.status_code for r in responses]==[200,200]
            assert responses[0].json()["id"]==responses[1].json()["id"]
            first.delete(f"/candidate/saved-jobs/{ids[0]}")
            barrier=Barrier(2)
            with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(save,[(first,ids[0]),(second,ids[1])]))
            assert sorted(r.status_code for r in responses)==[200,409]
            with factory() as db:assert db.query(SavedJob).count()==1
    finally:
        app.dependency_overrides.clear();engine.dispose()
