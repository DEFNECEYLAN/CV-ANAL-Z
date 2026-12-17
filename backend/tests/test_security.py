import os
os.environ["DATABASE_URL"] = "sqlite://"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.database import Base, get_db
from app.main import app, _buckets
from app.models import User
from app.security import hash_password, verify_password
from app.sandbox import run_python, run_javascript
from app.cv_parser import extract_text

@pytest.fixture
def clients(tmp_path, monkeypatch):
    monkeypatch.setattr("app.main.UPLOAD_DIR", tmp_path)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine)
    def db_override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = db_override
    _buckets.clear()
    headers = {"X-CVDoJo-Request": "1"}
    with factory() as db:
        db.add(User(name="Recruiter",email="hr@example.com",role="recruiter",password_hash=hash_password("Strong-HR-Password!7")))
        db.commit()
    with TestClient(app, headers=headers) as hr, TestClient(app, headers=headers) as a, TestClient(app, headers=headers) as b:
        assert hr.post("/auth/login", json={"email":"hr@example.com", "password":"Strong-HR-Password!7"}).status_code == 200
        for c, name in [(a,"alice"),(b,"bob")]:
            r=c.post("/auth/register",json={"name":name,"email":f"{name}@example.com","password":"Strong-Candidate-Password!7"})
            assert r.status_code == 201
            assert "HttpOnly" in r.headers["set-cookie"]
            assert "samesite=strict" in r.headers["set-cookie"].lower()
            assert r.json()["token"] == ""
        yield hr,a,b
    app.dependency_overrides.clear()
    engine.dispose()

def job(hr):
    r=hr.post("/jobs",json={"title":"Backend Developer","department":"Engineering","level":"Junior","description":"Develop Python services with FastAPI and SQL for business workflows.","skills":["Python","SQL"]})
    assert r.status_code == 200
    from uuid import uuid4
    draft=r.json()
    published=hr.patch(f"/jobs/{draft['id']}",json={key:draft[key] for key in ("title","department","level","location","description","skills")} | {"status":"published","expected_version":draft["version"],"reason":"İlan koşulları kontrol edilerek yayıma açıldı.","request_id":str(uuid4())})
    assert published.status_code == 200
    return draft["id"]


def test_library_docx_reanalysis_and_submission_use_original_tables(clients):
    from io import BytesIO
    from docx import Document
    from app.models import CandidateCV
    hr,a,b=clients
    jid=job(hr)
    book=Document()
    book.add_paragraph("Özgeçmiş sahibi Alice. Kurumsal geliştirme deneyimi.")
    book.add_table(rows=1,cols=1).cell(0,0).text="Python ve SQL ile servis geliştirdim."
    buffer=BytesIO();book.save(buffer)
    uploaded=a.post("/candidate/cvs",data={"title":"Tablolu CV"},files={"cv":("cv.docx",buffer.getvalue(),"application/vnd.openxmlformats-officedocument.wordprocessingml.document")})
    assert uploaded.status_code==201
    cid=uploaded.json()["document"]["id"]
    gen=app.dependency_overrides[get_db]();db=next(gen)
    cached=db.get(CandidateCV,cid);cached.extracted_text="Eski okuyucu tablodaki yetkinlikleri atladı.";db.commit();gen.close()
    assert b.get(f"/candidate/cvs/{cid}").status_code==404
    assert "Python" in a.get(f"/candidate/cvs/{cid}").json()["extracted_text"]
    analyzed=a.post(f"/candidate/cvs/{cid}/analyze",json={"job_id":jid,"job_version":2})
    assert analyzed.status_code==200
    assert analyzed.json()["matched_skills"]==["Python","SQL"]
    assert a.get("/candidate/applications").json()["items"]==[]
    submitted=a.post("/applications",data={"job_id":jid,"job_version":2,"cv_id":cid,"full_name":"Alice","email":"alice@example.com"})
    assert submitted.status_code==200
    assert submitted.json()["score"]==analyzed.json()["score"]
    assert "Python" in submitted.json()["cv_text"]
    saved=hr.get(f"/applications/{submitted.json()['id']}").json()
    assert saved["explanation"]["scoring"]["matches_saved_score"]

def test_permissions_and_exam_ownership(clients):
    hr,a,b=clients
    assert a.get("/applications").status_code == 403
    jid=job(hr)
    r=a.post(f"/jobs/{jid}/exam",json={"full_name":"Alice","email":"alice@example.com"})
    assert r.status_code == 200
    eid=r.json()["id"]
    assert all(q["kind"] != "code" for q in r.json()["questions"])
    for path in [f"/exams/{eid}"]:
        assert b.get(path).status_code == 404
    for action in ["start","tab","submit"]:
        assert b.post(f"/exams/{eid}/{action}",json={"answers":[]}).status_code == 404
    assert b.get("/exams?email=alice@example.com").json() == []
    assert a.post(f"/exams/{eid}/start").status_code == 200
    assert a.post(f"/exams/{eid}/submit",json={"answers":[]}).status_code == 200
    assert a.post(f"/exams/{eid}/submit",json={"answers":[]}).status_code == 409
    assert hr.get(f"/exams/{eid}/review").status_code == 200

def test_csrf_logout_and_upload(clients):
    hr,a,b=clients
    assert a.post("/auth/logout",headers={"Origin":"https://evil.example"}).status_code == 403
    jid=job(hr)
    fields={"job_id":str(jid),"job_version":"2","full_name":"Alice","email":"alice@example.com"}
    assert a.post("/applications",data=fields,files={"cv":("fake.pdf",b"Not a PDF","application/pdf")}).status_code == 422
    valid = a.post("/applications", data=fields, files={"cv":("cv.txt", b"Python developer with SQL and FastAPI experience in backend application development.")})
    assert valid.status_code == 200
    assert valid.json()["email"] == "alice@example.com"
    report = valid.json()["explanation"]
    assert report["direct_count"] == 2
    assert report["scoring"]["matches_saved_score"]
    application_id = valid.json()["id"]
    detail = hr.get(f"/applications/{application_id}").json()
    assert detail["explanation"] == report
    assert "explanation" not in hr.get("/applications").json()[0]
    fields["email"]="bob@example.com"
    assert a.post("/applications",data=fields,files={"cv":("cv.txt",b"Python developer with SQL experience in backend application development.")}).status_code == 403
    stolen = a.cookies.get("cvdojo_session")
    assert a.post("/auth/logout").status_code == 200
    b.cookies.set("cvdojo_session", stolen)
    assert b.get("/auth/me").status_code == 401
    assert a.get("/auth/me").status_code == 401

def test_passwords_and_host_execution():
    hashed=hash_password("Strong-Password!7")
    assert hashed.startswith("$argon2")
    assert verify_password("Strong-Password!7",hashed)
    assert not verify_password("wrong",hashed)
    assert not run_python("print(1)",["assert True"])["ok"]
    assert not run_javascript("function cozum() {}",["true"])["ok"]
    with pytest.raises(ValueError):
        extract_text("fake.pdf",b"x"*100)

def test_csrf_missing_header_and_rate_limit(clients):
    _,a,_=clients
    with TestClient(app) as anonymous:
        assert anonymous.post("/auth/logout").status_code == 403
        assert anonymous.get("/applications").status_code == 401
    assert all(a.get("/auth/me").status_code == 200 for _ in range(20))
    statuses=[a.post("/auth/login",json={"email":"unknown@example.com","password":"wrong"}).status_code for _ in range(16)]
    assert 429 in statuses


def apply_candidate(client, job_id, name, email, content):
    r=client.post("/applications",data={"job_id":str(job_id),"job_version":str(next(job["version"] for job in client.get("/jobs").json() if job["id"]==job_id)),"full_name":name,"email":email},files={"cv":("cv.txt",content.encode())})
    assert r.status_code == 200
    return r.json()["id"]


def test_comparison_same_job_order_evidence_and_null_scores(clients):
    hr,a,b=clients
    jid=job(hr)
    alice=apply_candidate(a,jid,"Alice","alice@example.com","FastAPI ile servis geliştirdim. Docker ve Git kullanarak uygulamaları dağıttım.")
    bob=apply_candidate(b,jid,"Bob","bob@example.com","Python ve SQL ile raporlar hazırladım. Ekip ile veri işleme projeleri geliştirdim.")
    response=hr.post("/applications/compare",json={"application_ids":[bob,alice]})
    assert response.status_code == 200
    data=response.json()
    assert data["job"]["id"] == jid
    assert data["skills"] == ["Python","SQL"]
    assert [c["id"] for c in data["candidates"]] == [bob,alice]
    assert data["candidates"][0]["explanation"]["direct_count"] == 2
    assert data["candidates"][1]["explanation"]["inferred_count"] == 1
    assert data["candidates"][1]["explanation"]["missing_count"] == 1
    assert {t["skill"] for t in data["candidates"][1]["interview_topics"]} == {"Python","SQL"}
    for candidate in data["candidates"]:
        assert candidate["exam_score"] is None
        assert candidate["composite_score"] is None
        assert not {"email","cv_text","cv_filename","sections"}.intersection(candidate)
    # A real zero score remains distinct from a pending or absent exam.
    exam=hr.post(f"/applications/{bob}/exam").json()
    assert b.post(f"/exams/{exam['id']}/start").status_code == 200
    assert b.post(f"/exams/{exam['id']}/submit",json={"answers":[]}).status_code == 200
    compared=hr.post("/applications/compare",json={"application_ids":[alice,bob]}).json()
    assert compared["candidates"][1]["exam_score"] == 0
    assert compared["candidates"][1]["composite_score"] is not None
    assert a.post("/applications/compare",json={"application_ids":[alice,bob]}).status_code == 403
    with TestClient(app, headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.post("/applications/compare",json={"application_ids":[alice,bob]}).status_code == 401


def test_comparison_rejects_cross_job_and_invalid_selections(clients):
    hr,a,b=clients
    first,second=job(hr),job(hr)
    alice=apply_candidate(a,first,"Alice","alice@example.com","Python ve SQL projelerinde backend servisleri üzerinde deneyim sahibiyim.")
    bob=apply_candidate(b,second,"Bob","bob@example.com","Python ve SQL projelerinde backend servisleri üzerinde deneyim sahibiyim.")
    assert hr.post("/applications/compare",json={"application_ids":[alice,bob]}).status_code == 422
    assert hr.post("/applications/compare",json={"application_ids":[alice,2147483647]}).status_code == 404
    for ids in [[],[alice],[alice,bob,3,4],[alice,alice],[-1,bob],[str(alice),bob],[True,bob],[2**64,bob]]:
        assert hr.post("/applications/compare",json={"application_ids":ids}).status_code == 422
    # Three distinct applications from one job are supported.
    bob_same=apply_candidate(b,first,"Bob","bob@example.com","SQL ve Python ile backend uygulama geliştirme deneyimim bulunmaktadır.")
    another=apply_candidate(a,first,"Alice","alice@example.com","Python ve SQL projelerinde farklı bir proje ile backend deneyimim bulunmaktadır.")
    assert hr.post("/applications/compare",json={"application_ids":[alice,bob_same,another]}).status_code == 422
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as carol:
        assert carol.post("/auth/register",json={"name":"Carol","email":"carol@example.com","password":"Strong-Carol-Password!7"}).status_code == 201
        third=apply_candidate(carol,first,"Carol","carol@example.com","Python ve SQL alanında backend servisleri geliştirerek proje deneyimi kazandım.")
        assert len(hr.post("/applications/compare",json={"application_ids":[alice,bob_same,third]}).json()["candidates"]) == 3


def review_payload(**overrides):
    from uuid import uuid4
    return {"request_id":str(uuid4()),"note":"Aday servis tasarımı yaklaşımını somut bir proje üzerinden açıkladı.",
            "strengths":"API tasarımı ve hata yönetimi","verification":"Docker dağıtım deneyimi doğrulanacak.",
            "decision":"advance","rationale":"Pozisyonun API geliştirme gereksinimlerini proje örnekleriyle karşıladı.",**overrides}


def test_reviews_author_history_idempotency_and_stage_preservation(clients):
    hr,a,b=clients
    jid=job(hr)
    aid=apply_candidate(a,jid,"Alice","alice@example.com","Python ve SQL geliştirici olarak backend servislerinde deneyim sahibiyim.")
    url=f"/applications/{aid}/reviews"
    assert hr.get(url).json() == {"items":[],"next_cursor":None}
    payload=review_payload()
    response=hr.post(url,json=payload)
    assert response.status_code == 201
    record=response.json()
    assert record["author_name"] == "Recruiter"
    assert record["created_at"].endswith("Z")
    assert record["application_id"] == aid
    assert record["rationale"] == payload["rationale"]
    assert "request_id" not in record
    assert hr.post(url,json=payload).json()["id"] == record["id"]
    assert hr.post(url,json={**payload,"note":"Aynı anahtarla farklı bir görüşme notu eklenmeye çalışılıyor."}).status_code == 409
    second=hr.post(url,json=review_payload(note="İkinci görüşmede dağıtım örneği incelendi.",decision="undecided",rationale="")).json()
    listed=hr.get(url).json()["items"]
    assert [r["id"] for r in listed] == [second["id"],record["id"]]
    assert listed[-1] == record
    assert hr.get(f"/applications/{aid}").json()["stage"] == "basvuru"
    assert hr.patch(f"{url}/{record['id']}",json={"note":"Değiştir"}).status_code in (404,405)
    assert hr.delete(f"{url}/{record['id']}").status_code in (403,404,405)


def test_reviews_validation_access_and_pagination(clients):
    hr,a,b=clients
    jid=job(hr)
    aid=apply_candidate(a,jid,"Alice","alice@example.com","Python geliştirici olarak SQL projeleri ve veri işleme alanında deneyim sahibiyim.")
    other=apply_candidate(b,jid,"Bob","bob@example.com","SQL geliştirici olarak Python projeleri ve veri işleme alanında deneyim sahibiyim.")
    url=f"/applications/{aid}/reviews"
    for client in (a,b):
        assert client.get(url).status_code == 403
        assert client.post(url,json=review_payload()).status_code == 403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.get(url).status_code == 401
        assert anonymous.post(url,json=review_payload()).status_code == 401
    for payload in [review_payload(note=" "*30),review_payload(note="x"*6001),review_payload(strengths="x"*2001),review_payload(verification="x"*2001),review_payload(rationale=" "),review_payload(decision="invalid"),review_payload(author_name="Forged"),review_payload(created_at="2020-01-01"),review_payload(request_id="invalid")]:
        assert hr.post(url,json=payload).status_code == 422
    assert hr.get("/applications/2147483647/reviews").status_code == 404
    assert hr.post("/applications/2147483647/reviews",json=review_payload()).status_code == 404
    ids=[]
    for index in range(4):
        ids.append(hr.post(url,json=review_payload(note=f"Görüşme kaydı {index}: somut proje sorumlulukları incelendi.")).json()["id"])
    first=hr.get(url+"?limit=2").json()
    assert [r["id"] for r in first["items"]] == ids[::-1][:2]
    second=hr.get(url+f"?limit=2&before_id={first['next_cursor']}").json()
    assert [r["id"] for r in second["items"]] == ids[::-1][2:]
    assert second["next_cursor"] is None
    assert hr.get(url+"?limit=1000").status_code == 422
    assert hr.get(url+"?before_id=-1").status_code == 422
    assert hr.get(f"/applications/{other}/reviews").json()["items"] == []
    assert "reviews" not in hr.get("/applications").json()[0]


def test_reviews_request_keys_cannot_be_reused_by_other_authors_or_applications(clients):
    hr,a,b=clients
    jid=job(hr)
    aid=apply_candidate(a,jid,"Alice","alice@example.com","Python geliştirici olarak backend servisleri geliştirme deneyimi kazandım.")
    other=apply_candidate(b,jid,"Bob","bob@example.com","Python geliştirici olarak backend servisleri geliştirme deneyimi kazandım.")
    payload=review_payload()
    assert hr.post(f"/applications/{aid}/reviews",json=payload).status_code == 201
    assert hr.post(f"/applications/{other}/reviews",json=payload).status_code == 409
    generator=app.dependency_overrides[get_db]()
    db=next(generator)
    db.add(User(name="Second Recruiter",email="second-hr@example.com",role="recruiter",password_hash=hash_password("Second-Recruiter-Password!7")))
    db.commit();generator.close()
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
        assert second.post("/auth/login",json={"email":"second-hr@example.com","password":"Second-Recruiter-Password!7"}).status_code == 200
        assert second.post(f"/applications/{aid}/reviews",json=payload).status_code == 409
        new=second.post(f"/applications/{aid}/reviews",json=review_payload(note="İkinci İK uzmanı teknik görüşme değerlendirmesini ekledi.")).json()
        assert new["author_name"] == "Second Recruiter"


def stage_payload(stage="mulakat", expected="basvuru", **overrides):
    from uuid import uuid4
    return {"stage":stage,"expected_stage":expected,"reason":"İlk değerlendirme sonucunda pozisyon gereksinimleri için görüşme planlandı.","request_id":str(uuid4()),**overrides}


def test_stage_changes_record_actor_reason_and_are_idempotent(clients):
    hr,a,b=clients
    aid=apply_candidate(a,job(hr),"Alice","alice@example.com","Python ve SQL ile backend servisleri geliştiren bir yazılımcıyım.")
    url=f"/applications/{aid}"
    initial=hr.get(url+"/timeline").json()
    assert [e["kind"] for e in initial["items"]] == ["application"]
    payload=stage_payload()
    assert hr.patch(url+"/stage",json=payload).json()["stage"] == "mulakat"
    assert hr.patch(url+"/stage",json=payload).status_code == 200
    history=hr.get(url+"/timeline").json()["items"]
    assert len(history) == 2
    event=history[0]
    assert event["author_name"] == "Recruiter"
    assert event["from_stage"] == "basvuru"
    assert event["to_stage"] == "mulakat"
    assert event["reason"] == payload["reason"]
    assert event["created_at"].endswith("Z")
    assert hr.patch(url+"/stage",json={**payload,"reason":"Aynı anahtar farklı bir gerekçe ile kullanıldı."}).status_code == 409
    assert hr.patch(url+"/stage",json=stage_payload("teklif","basvuru")).status_code == 409
    assert hr.patch(url+"/stage",json=stage_payload("mulakat","mulakat")).status_code == 200
    assert len(hr.get(url+"/timeline").json()["items"]) == 2
    assert hr.patch(url+"/stage",json=stage_payload("teklif","mulakat")).status_code == 200
    # Retrying an older successful operation never rewinds the current stage.
    assert hr.patch(url+"/stage",json=payload).json()["stage"] == "teklif"
    assert len(hr.get(url+"/timeline").json()["items"]) == 3


def test_timeline_access_and_stage_validation(clients):
    hr,a,b=clients
    aid=apply_candidate(a,job(hr),"Alice","alice@example.com","Python ve SQL ile backend servisleri geliştirme deneyimim bulunuyor.")
    url=f"/applications/{aid}"
    for client in (a,b):
        assert client.get(url+"/timeline").status_code == 403
        assert client.patch(url+"/stage",json=stage_payload()).status_code == 403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.get(url+"/timeline").status_code == 401
        assert anonymous.patch(url+"/stage",json=stage_payload()).status_code == 401
    for payload in [stage_payload(reason=" "),stage_payload(reason="x"*2001),stage_payload(stage="invalid"),stage_payload(expected="invalid"),stage_payload(author_name="Forged"),stage_payload(request_id="bad")]:
        assert hr.patch(url+"/stage",json=payload).status_code == 422
    assert hr.patch(url+"/stage",json={"stage":"mulakat"}).status_code == 422
    assert hr.get(url+"/timeline?cursor=bad").status_code == 422
    assert hr.get(url+"/timeline?limit=100").status_code == 422
    assert hr.get("/applications/2147483647/timeline").status_code == 404
    assert hr.get(url).json()["stage"] == "basvuru"


def test_timeline_combines_reviews_with_stages_and_paginates_tied_times(clients):
    from app.models import StageTransition, RecruiterReview
    from datetime import datetime
    hr,a,b=clients
    jid=job(hr)
    aid=apply_candidate(a,jid,"Alice","alice@example.com","Python ve SQL ile backend servisleri geliştirme alanında deneyimim bulunuyor.")
    other=apply_candidate(b,jid,"Bob","bob@example.com","SQL ve Python ile veri işleme alanında uygulamalar geliştirdim.")
    url=f"/applications/{aid}"
    for stage,expected in [("on_eleme","basvuru"),("mulakat","on_eleme"),("teklif","mulakat")]:
        assert hr.patch(url+"/stage",json=stage_payload(stage,expected)).status_code == 200
    for _ in range(2):
        assert hr.post(url+"/reviews",json=review_payload()).status_code == 201
    generator=app.dependency_overrides[get_db]();db=next(generator)
    same=datetime(2030,1,1,12)
    db.query(StageTransition).filter(StageTransition.application_id==aid).update({"created_at":same})
    db.query(RecruiterReview).filter(RecruiterReview.application_id==aid).update({"created_at":same})
    db.commit();generator.close()
    all_events=[];cursor=None
    for _ in range(4):
        response=hr.get(url+"/timeline",params={"limit":2,**({"cursor":cursor} if cursor else {})})
        assert response.status_code == 200
        page=response.json();all_events+=page["items"];cursor=page["next_cursor"]
        if cursor is None:break
        assert hr.get(f"/applications/{other}/timeline",params={"cursor":cursor}).status_code == 422
    assert len(all_events) == 6
    assert len({(e["kind"],e["event_id"]) for e in all_events}) == 6
    assert [e["kind"] for e in all_events] == ["stage"]*3 + ["review"]*2 + ["application"]
    assert cursor is None


def test_exam_assignment_records_its_automatic_stage_change_once(clients):
    hr,a,b=clients
    aid=apply_candidate(a,job(hr),"Alice","alice@example.com","Python ve SQL ile backend servisleri ve uygulamalar geliştirdim.")
    url=f"/applications/{aid}"
    assert hr.post(url+"/exam").status_code == 200
    assert hr.post(url+"/exam").status_code == 200
    events=hr.get(url+"/timeline").json()["items"]
    assert len(events) == 2
    assert events[0]["to_stage"] == "sinav"
    assert events[0]["reason"] == "Başvuruya mesleki değerlendirme atandı."
    assert hr.get(url).json()["stage"] == "sinav"


def test_normal_rate_limits_are_separate_for_verified_users(clients, monkeypatch):
    hr,a,b=clients
    monkeypatch.setattr("app.main._API_RATE_LIMIT",5)
    for _ in range(3):
        assert a.get("/auth/me").status_code == 200
        assert b.get("/auth/me").status_code == 200
    assert a.get("/auth/me").status_code == 200
    assert a.get("/auth/me").status_code == 200
    assert a.get("/auth/me").status_code == 429
    assert b.get("/auth/me").status_code == 200
    assert hr.get("/auth/me").status_code == 200
    from app.security import rate_principal
    from starlette.requests import Request
    def request(token):
        return Request({"type":"http","headers":[(b"cookie",f"cvdojo_session={token}".encode())],"client":("127.0.0.1",1234)})
    assert rate_principal(request("forged.payload.signature")) == "ip:127.0.0.1"


def draft_job(hr, **overrides):
    from uuid import uuid4
    payload={"title":"İlan yönetimi doğrulaması","department":"Mühendislik","level":"Junior","description":"Python ve SQL ile iş süreçlerini destekleyen servisler geliştirin.","skills":["Python","SQL"],"request_id":str(uuid4()),**overrides}
    response=hr.post("/jobs",json=payload)
    assert response.status_code == 200
    return response.json(),payload


def edit_job_api(hr, job, **overrides):
    from uuid import uuid4
    payload={key:job[key] for key in ("title","department","level","location","description","skills","status")}
    payload.update(expected_version=job["version"],reason="İlan koşulları ve yayın durumu gözden geçirilerek güncellendi.",request_id=str(uuid4()))
    payload.update(overrides)
    return hr.patch(f"/jobs/{job['id']}",json=payload),payload


def test_job_draft_publish_edit_close_reopen_and_audit(clients):
    hr,a,b=clients
    draft,payload=draft_job(hr)
    assert draft["status"] == "draft" and draft["version"] == 1
    assert a.get("/jobs").json() == []
    assert hr.post("/jobs",json=payload).json()["id"] == draft["id"]
    assert len(hr.get("/recruiter/jobs").json()) == 1
    assert a.get("/recruiter/jobs").status_code == 403
    assert a.get(f"/jobs/{draft['id']}/history").status_code == 403
    assert a.patch(f"/jobs/{draft['id']}",json={**payload,"expected_version":1,"status":"published","reason":"İlanı yayına alma doğrulaması."}).status_code == 403
    opened,update=edit_job_api(hr,draft,status="published")
    assert opened.status_code == 200
    opened=opened.json();assert opened["version"] == 2
    assert len(a.get("/jobs").json()) == 1
    assert "application_count" not in a.get("/jobs").json()[0]
    assert hr.patch(f"/jobs/{opened['id']}",json=update).json()["version"] == 2
    changed,_=edit_job_api(hr,opened,title="Güncellenmiş Backend Pozisyonu")
    assert changed.status_code == 200
    changed=changed.json()
    assert edit_job_api(hr,opened,description="Eski bir ekran üzerinden gönderilen içerik güncellemesi.")[0].status_code == 409
    closed,_=edit_job_api(hr,changed,status="closed")
    assert closed.status_code == 200
    closed=closed.json();assert a.get("/jobs").json() == []
    assert edit_job_api(hr,closed,status="draft")[0].status_code == 422
    assert edit_job_api(hr,closed,status="published")[0].status_code == 200
    history=hr.get(f"/jobs/{draft['id']}/history").json()["items"]
    assert [entry["version"] for entry in history] == [5,4,3,2,1]
    assert history[0]["author_name"] == "Recruiter"
    assert history[2]["before"]["title"] == draft["title"]
    assert history[2]["after"]["title"] == changed["title"]
    assert hr.get(f"/jobs/{draft['id']}/history?limit=2").json()["next_cursor"] is not None
    assert hr.get("/stats").json()["jobs"] == 1


def test_job_closure_stale_submissions_and_frozen_application_basis(clients):
    hr,a,b=clients
    draft,_=draft_job(hr)
    url=f"/jobs/{draft['id']}"
    fields={"job_id":str(draft["id"]),"job_version":"1","full_name":"Alice","email":"alice@example.com"}
    cv={"cv":("cv.txt",b"Python and SQL developer with backend project and service implementation experience.")}
    assert a.post("/applications",data=fields,files=cv).status_code == 409
    assert a.post(url+"/exam",json={"full_name":"Alice","email":"alice@example.com"}).status_code == 409
    opened=edit_job_api(hr,draft,status="published")[0].json();fields["job_version"]="2"
    submitted=a.post("/applications",data=fields,files=cv)
    assert submitted.status_code == 200
    original=submitted.json();assert original["job_basis"]["source"] == "submission"
    assert original["job_basis"]["version"] == 2
    edited=edit_job_api(hr,opened,skills=["Docker"],description="Docker uygulamaları ve konteyner dağıtımı konusunda deneyim arıyoruz.")[0].json()
    previous=hr.get(f"/applications/{original['id']}").json()
    for key in ("score","skill_score","semantic_score","explanation","job_basis","gap"):
        assert previous[key] == original[key]
    assert a.post("/applications",data=fields,files=cv).status_code == 409
    fields["job_version"]=str(edited["version"])
    new_fields={**fields,"full_name":"Bob","email":"bob@example.com"}
    new_response=b.post("/applications",data=new_fields,files=cv)
    assert new_response.status_code == 200
    new=new_response.json()
    comparison=hr.post("/applications/compare",json={"application_ids":[original["id"],new["id"]]}).json()
    assert comparison["skills"] == ["Python","SQL","Docker"]
    assert [candidate["job_basis"]["version"] for candidate in comparison["candidates"]] == [2,3]
    assert {entry["skill"] for entry in comparison["candidates"][0]["explanation"]["skills"]} == {"Python","SQL"}
    closed=edit_job_api(hr,edited,status="closed")[0].json();fields["job_version"]=str(closed["version"])
    assert a.post("/applications",data=fields,files=cv).status_code == 409
    assert a.post(url+"/exam",json={"full_name":"Alice","email":"alice@example.com"}).status_code == 409
    assert hr.get(f"/applications/{original['id']}").status_code == 200
    assert hr.post(f"/applications/{original['id']}/exam").status_code == 200


def test_drafts_allow_incomplete_content_but_publishing_validates_it(clients):
    hr,a,b=clients
    draft,_=draft_job(hr,description="",skills=[])
    assert edit_job_api(hr,draft,status="published")[0].status_code == 422
    assert edit_job_api(hr,draft,status="closed")[0].status_code == 422
    assert edit_job_api(hr,draft,reason=" ")[0].status_code == 422
    assert edit_job_api(hr,draft,status="invalid")[0].status_code == 422
    assert edit_job_api(hr,draft,expected_version=True)[0].status_code == 422
    assert edit_job_api(hr,draft,author_name="Forged")[0].status_code == 422
    assert hr.get(f"/jobs/{draft['id']}/history?limit=100").status_code == 422


def test_candidate_tracking_is_owner_scoped_and_never_exposes_internal_records(clients):
    hr,a,b=clients
    jid=job(hr)
    alice=apply_candidate(a,jid,"Alice","alice@example.com","Python ve SQL ile backend uygulamaları geliştiren bir yazılımcıyım.")
    bob=apply_candidate(b,jid,"Bob","bob@example.com","Python ve SQL ile backend uygulamaları geliştirme deneyimim bulunuyor.")
    private_note="PRIVATE_INTERVIEW_NOTE_DO_NOT_EXPOSE"
    private_reason="PRIVATE_STAGE_REASON_DO_NOT_EXPOSE"
    assert hr.post(f"/applications/{alice}/reviews",json=review_payload(note=private_note,rationale="PRIVATE_DECISION_REASON_DO_NOT_EXPOSE")).status_code == 201
    assert hr.patch(f"/applications/{alice}/stage",json=stage_payload(reason=private_reason)).status_code == 200
    assert [item["id"] for item in a.get("/candidate/applications").json()["items"]] == [alice]
    assert [item["id"] for item in b.get("/candidate/applications?email=alice@example.com").json()["items"]] == [bob]
    response=a.get(f"/candidate/applications/{alice}")
    assert response.status_code == 200
    detail=response.json()
    assert detail["stage"] == "mulakat"
    assert detail["job_basis"]["source"] == "submission"
    assert detail["explanation"]["scoring"]["matches_saved_score"]
    assert detail["created_at"].endswith("Z")
    assert not {"composite_score","reviews","timeline","author_name","reason","rationale","email","cv_text"}.intersection(detail)
    assert "PRIVATE_" not in response.text
    assert b.get(f"/candidate/applications/{alice}").status_code == 404
    assert a.get(f"/candidate/applications/{bob}").status_code == 404
    assert a.get("/candidate/applications/2147483647").status_code == 404
    assert hr.get("/candidate/applications").status_code == 403
    assert hr.get(f"/candidate/applications/{alice}").status_code == 403
    with TestClient(app) as anonymous:
        assert anonymous.get("/candidate/applications").status_code == 401
        assert anonymous.get(f"/candidate/applications/{alice}").status_code == 401
    assert a.patch(f"/candidate/applications/{alice}",json={"stage":"teklif"}).status_code in (404,405)
    assert a.get(f"/applications/{alice}/timeline").status_code == 403


def test_candidate_tracking_pages_filters_closed_jobs_and_owned_exams(clients):
    hr,a,b=clients
    jid=job(hr)
    ids=[apply_candidate(a,jid,"Alice","alice@example.com","Python ve SQL ile veri işleme ve backend servisleri geliştirdim.") for _ in range(3)]
    assert hr.patch(f"/applications/{ids[1]}/stage",json=stage_payload()).status_code == 200
    assert [item["id"] for item in a.get("/candidate/applications?stage=mulakat").json()["items"]] == [ids[1]]
    first=a.get("/candidate/applications?limit=2").json()
    assert [item["id"] for item in first["items"]] == ids[::-1][:2]
    second=a.get(f"/candidate/applications?limit=2&before_id={first['next_cursor']}").json()
    assert [item["id"] for item in second["items"]] == [ids[0]]
    assert second["next_cursor"] is None
    assert a.get("/candidate/applications?limit=100").status_code == 422
    assert a.get("/candidate/applications?before_id=-1").status_code == 422
    assert a.get("/candidate/applications?stage=invalid").status_code == 422
    exam=hr.post(f"/applications/{ids[0]}/exam").json()
    detail=a.get(f"/candidate/applications/{ids[0]}").json()
    assert detail["exam_id"] == exam["id"] and detail["exam_status"] == "ready"
    assert b.get(f"/exams/{exam['id']}").status_code == 404
    assert a.get(f"/exams/{exam['id']}").status_code == 200
    current=hr.get("/recruiter/jobs").json()[0]
    assert edit_job_api(hr,current,status="closed")[0].status_code == 200
    assert len(a.get("/candidate/applications").json()["items"]) == 3
    assert a.get(f"/candidate/applications/{ids[0]}").json()["job_status"] == "closed"


def test_candidate_tracking_uses_account_id_not_claimed_email(clients):
    from app.models import Application
    hr,a,b=clients
    jid=job(hr)
    bob=apply_candidate(b,jid,"Bob","bob@example.com","SQL ve Python ile raporlama ve backend projeleri geliştirdim.")
    generator=app.dependency_overrides[get_db]();db=next(generator)
    # A legacy/imported record's email alone never grants access.
    orphan=Application(job_id=jid,full_name="Imported",email="alice@example.com",cv_filename="cv.txt",cv_text="PRIVATE_IMPORTED_CV")
    db.add(orphan);db.flush();orphan_id=orphan.id
    db.get(Application,bob).email="alice@example.com"
    db.commit();generator.close()
    assert a.get("/candidate/applications").json()["items"] == []
    assert a.get(f"/candidate/applications/{orphan_id}").status_code == 404
    assert a.get(f"/candidate/applications/{bob}").status_code == 404
    assert b.get(f"/candidate/applications/{bob}").status_code == 200


CV_CONTENT="Deneyim\nPython ve SQL ile kurum içi uygulamalar ve backend servisleri geliştirdim."

def upload_cv(client,title="Backend CV",content=CV_CONTENT,filename="ozgecmis.txt"):
    return client.post("/candidate/cvs",data={"title":title},files={"cv":(filename,content.encode() if isinstance(content,str) else content)})


def test_cv_library_owner_crud_download_and_duplicate_upload(clients):
    hr,a,b=clients
    response=upload_cv(a,filename="../../özgeçmiş.txt")
    assert response.status_code == 201
    data=response.json();doc=data["document"]
    assert not data["already_exists"]
    assert doc["filename"]=="özgeçmiş.txt"
    assert not {"content","extracted_text","sha256","candidate_user_id"}.intersection(doc)
    cid=doc["id"];url=f"/candidate/cvs/{cid}"
    assert a.get("/candidate/cvs").json()["items"] == [doc]
    assert b.get("/candidate/cvs").json()["items"] == []
    assert a.get(url).json()["extracted_text"] == CV_CONTENT
    download=a.get(url+"/download")
    assert download.content == CV_CONTENT.encode()
    assert download.headers["content-disposition"].startswith("attachment;")
    assert download.headers["x-content-type-options"]=="nosniff"
    assert ".." not in download.headers["content-disposition"]
    assert a.patch(url,json={"title":"Yeni Backend CV"}).json()["title"]=="Yeni Backend CV"
    assert a.get(url+"/download").content==CV_CONTENT.encode()
    repeat=upload_cv(a,title="Aynı dosyanın yeni adı")
    assert repeat.json()["already_exists"] and repeat.json()["document"]["id"]==cid
    assert len(a.get("/candidate/cvs").json()["items"])==1
    assert upload_cv(b).json()["document"]["id"]!=cid
    for suffix in ("","/download"):
        assert b.get(url+suffix).status_code==404
        assert hr.get(url+suffix).status_code==403
    assert b.patch(url,json={"title":"Yetkisiz yeni ad"}).status_code==404
    assert b.delete(url).status_code==404
    assert hr.get("/candidate/cvs").status_code==403
    assert upload_cv(hr).status_code==403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.get("/candidate/cvs").status_code==401
        assert anonymous.get(url+"/download").status_code==401


def test_private_cv_analysis_does_not_create_application_and_can_be_applied_explicitly(clients):
    hr,a,b=clients
    jid=job(hr);doc=upload_cv(a).json()["document"];cid=doc["id"]
    body={"job_id":jid,"job_version":2}
    assert b.post(f"/candidate/cvs/{cid}/analyze",json=body).status_code==404
    assert hr.post(f"/candidate/cvs/{cid}/analyze",json=body).status_code==403
    analysis=a.post(f"/candidate/cvs/{cid}/analyze",json=body)
    assert analysis.status_code==200
    result=analysis.json()
    assert result["job_basis"]["source"]=="analysis"
    assert result["explanation"]["scoring"]["matches_saved_score"]
    assert "application_id" not in result
    assert a.get("/candidate/applications").json()["items"]==[]
    assert hr.get("/applications").json()==[]
    assert hr.get("/stats").json()["applications"]==0
    assert a.post(f"/candidate/cvs/{cid}/analyze",json={**body,"job_version":1}).status_code==409
    assert a.post(f"/candidate/cvs/{cid}/analyze",json={**body,"job_id":True}).status_code==422
    fields={"job_id":str(jid),"job_version":"2","full_name":"Alice","email":"alice@example.com","cv_id":str(cid)}
    assert b.post("/applications",data={**fields,"full_name":"Bob","email":"bob@example.com"}).status_code==404
    assert a.post("/applications",data=fields,files={"cv":("cv.txt",CV_CONTENT.encode())}).status_code==422
    application=a.post("/applications",data=fields)
    assert application.status_code==200
    submitted=application.json()
    assert submitted["score"]==result["score"]
    assert submitted["job_basis"]["source"]=="submission"
    assert submitted["cv_text"]==CV_CONTENT
    assert a.delete(f"/candidate/cvs/{cid}").status_code==200
    assert a.get(f"/candidate/cvs/{cid}").status_code==404
    assert a.post(f"/candidate/cvs/{cid}/analyze",json=body).status_code==404
    preserved=a.get(f"/candidate/applications/{submitted['id']}").json()
    assert preserved["score"]==submitted["score"]
    assert preserved["cv_filename"]==doc["filename"]
    assert hr.get(f"/applications/{submitted['id']}").json()["cv_text"]==CV_CONTENT


def test_library_upload_validation_and_account_quota(clients,monkeypatch):
    hr,a,b=clients
    for content,filename,status in [(b"","cv.txt",422),(b"x"*100,"cv.exe",422),(b"x"*100,"cv.pdf",422),(b"x"*(5*1024*1024+1),"cv.txt",413)]:
        assert upload_cv(a,content=content,filename=filename).status_code==status
    assert upload_cv(a,title="   ").status_code==422
    assert a.get("/candidate/cvs").json()["items"]==[]
    doc=upload_cv(a).json()["document"]
    assert a.patch(f"/candidate/cvs/{doc['id']}",json={"title":"New","candidate_user_id":2}).status_code==422
    monkeypatch.setattr("app.cv_library.MAX_FILES",1)
    second=CV_CONTENT+" Docker ile dağıtım deneyimi."
    assert upload_cv(a,title="Docker CV",content=second).status_code==409
    assert upload_cv(a).json()["already_exists"]
    assert upload_cv(b,title="Bob CV",content=second).status_code==201
    monkeypatch.setattr("app.cv_library.MAX_FILES",20)
    monkeypatch.setattr("app.cv_library.MAX_BYTES",len(CV_CONTENT.encode())+len(second.encode())-1)
    assert upload_cv(a,title="Docker CV",content=second).status_code==409
    assert a.delete(f"/candidate/cvs/{doc['id']}").status_code==200
    assert upload_cv(a,title="Docker CV",content=second).status_code==201


def test_library_analysis_rejects_unpublished_and_closed_positions(clients):
    hr,a,b=clients
    doc=upload_cv(a).json()["document"]
    draft,_=draft_job(hr)
    url=f"/candidate/cvs/{doc['id']}/analyze"
    assert a.post(url,json={"job_id":draft["id"],"job_version":1}).status_code==409
    opened=edit_job_api(hr,draft,status="published")[0].json()
    assert a.post(url,json={"job_id":opened["id"],"job_version":opened["version"]}).status_code==200
    closed=edit_job_api(hr,opened,status="closed")[0].json()
    assert a.post(url,json={"job_id":closed["id"],"job_version":closed["version"]}).status_code==409
    assert hr.get("/applications").json()==[]


def test_streamed_cv_upload_is_bounded_without_content_length(clients):
    hr,a,b=clients
    prefix=b'--cvboundary\r\nContent-Disposition: form-data; name="title"\r\n\r\nBackend CV\r\n--cvboundary\r\nContent-Disposition: form-data; name="cv"; filename="cv.txt"\r\nContent-Type: text/plain\r\n\r\n'
    def body():
        yield prefix
        for _ in range(13):yield b"x"*(512*1024)
        yield b"\r\n--cvboundary--\r\n"
    response=a.post("/candidate/cvs",headers={"Content-Type":"multipart/form-data; boundary=cvboundary"},content=body())
    assert response.status_code==413
    assert a.get("/candidate/cvs").json()["items"]==[]


def test_own_cv_comparison_shared_basis_evidence_and_no_application(clients):
    hr,a,b=clients
    jid=job(hr)
    first=upload_cv(a,content="Deneyim: Python ile backend servisleri geliştirdim.").json()["document"]
    second=upload_cv(a,title="Yeni Backend CV",content="Deneyim: Python ile backend servisleri geliştirdim. SQL ile raporlama projesi hazırladım.").json()["document"]
    body={"cv_ids":[first["id"],second["id"]],"job_id":jid,"job_version":2}
    stats=hr.get("/stats").json()
    response=a.post("/candidate/cvs/compare",json=body)
    assert response.status_code==200,response.text
    result=response.json();left,right=result["results"]
    assert left["job_basis"]==right["job_basis"]==result["job_basis"]
    assert [left["cv_id"],right["cv_id"]]==body["cv_ids"]
    assert result["differences"]["score_delta"]==right["score"]-left["score"]
    assert result["differences"]["skill_contribution_delta"]==35
    sql=next(row for row in result["skills"] if row["skill"]=="SQL")
    assert sql["change"]=="new_match" and sql["left"]["evidence"] is None
    assert sql["right"]["evidence"]["match"]=="SQL"
    reverse=a.post("/candidate/cvs/compare",json={**body,"cv_ids":body["cv_ids"][::-1]}).json()
    assert reverse["differences"]=={k:-v for k,v in result["differences"].items()}
    assert next(row for row in reverse["skills"] if row["skill"]=="SQL")["change"]=="removed_match"
    single=a.post(f"/candidate/cvs/{first['id']}/analyze",json={"job_id":jid,"job_version":2}).json()
    assert single["score"]==left["score"] and single["explanation"]==left["explanation"]
    assert hr.get("/stats").json()==stats
    assert a.get("/candidate/applications").json()["items"]==[]
    assert a.get("/exams?email=alice@example.com").json()==[]


def test_cv_comparison_ownership_roles_and_input_validation(clients):
    hr,a,b=clients
    jid=job(hr)
    first=upload_cv(a).json()["document"]["id"]
    second=upload_cv(a,content=CV_CONTENT+" Docker ile dağıtım yaptım.").json()["document"]["id"]
    foreign=upload_cv(b).json()["document"]["id"]
    body={"cv_ids":[first,second],"job_id":jid,"job_version":2}
    assert hr.post("/candidate/cvs/compare",json=body).status_code==403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.post("/candidate/cvs/compare",json=body).status_code==401
    for ids in ([first,foreign],[foreign,first],[first,2147483647]):
        assert a.post("/candidate/cvs/compare",json={**body,"cv_ids":ids}).status_code==404
    for ids in ([first,first],[first],[],[first,second,foreign],[True,second],[str(first),second],[-1,second],[2147483648,second]):
        assert a.post("/candidate/cvs/compare",json={**body,"cv_ids":ids}).status_code==422
    assert a.post("/candidate/cvs/compare",json={**body,"unexpected":True}).status_code==422
    assert a.post("/candidate/cvs/compare",json={**body,"job_version":1}).status_code==409
    current=next(item for item in hr.get("/recruiter/jobs").json() if item["id"]==jid)
    closed=edit_job_api(hr,current,status="closed")[0].json()
    assert a.post("/candidate/cvs/compare",json={**body,"job_version":closed["version"]}).status_code==409
    draft,_=draft_job(hr)
    assert a.post("/candidate/cvs/compare",json={**body,"job_id":draft["id"],"job_version":1}).status_code==409
    assert a.post("/candidate/cvs/compare",json={**body,"job_id":2147483647}).status_code==404
    assert hr.get("/applications").json()==[]


def test_cv_comparison_inference_and_identical_text(clients):
    hr,a,b=clients
    jid=job(hr)
    text="FastAPI ile backend servisleri geliştirdim. SQL raporlama deneyimi."
    first=upload_cv(a,content=text).json()["document"]["id"]
    second=upload_cv(a,title="Doğrudan Python CV",content=text+" Python ile API geliştirdim.").json()["document"]["id"]
    body={"cv_ids":[first,second],"job_id":jid,"job_version":2}
    result=a.post("/candidate/cvs/compare",json=body).json()
    python=next(row for row in result["skills"] if row["skill"]=="Python")
    assert python["change"]=="became_direct"
    assert python["left"]["inference_path"]==["FastAPI","Python"]
    assert result["differences"]["skill_contribution_delta"]==0
    same=upload_cv(a,title="Aynı Metin Farklı Dosya",content=text+"   ").json()["document"]["id"]
    equal=a.post("/candidate/cvs/compare",json={**body,"cv_ids":[first,same]}).json()
    assert all(value==0 for value in equal["differences"].values())
    assert all(row["change"]=="unchanged" for row in equal["skills"])
