import json,re
from datetime import datetime,timedelta,date
from uuid import uuid4
from fastapi.testclient import TestClient
from app.main import app
from app.database import get_db
from app.models import Application,AccountAction,Job,ApplicationDraft
from test_security import clients,job,CV_CONTENT
from test_interviews import submitted,booking

def upload(client):
    result=client.post("/candidate/cvs",data={"title":"Başvuru CV"},files={"cv":("cv.txt",CV_CONTENT.encode(),"text/plain")})
    assert result.status_code==201,result.text
    return result.json()["document"]["id"]

def draft_body(cv_id=None,**changes):return {"request_id":str(uuid4()),"expected_version":0,"job_version":2,"cv_id":cv_id,"full_name":"Taslak Adayı","cover_letter":"İşe katkımı Python projelerimle sunmak istiyorum.",**changes}

def test_draft_privacy_stale_save_atomic_submission_and_replay(clients):
    hr,a,b=clients;jid=job(hr);cv=upload(a);body=draft_body(cv);url=f"/candidate/jobs/{jid}/draft"
    result=a.put(url,json=body);assert result.status_code==200,result.text
    record=result.json();did=record["id"]
    assert a.put(url,json=body).json()["version"]==1
    assert a.get("/candidate/applications").json()["items"]==[]
    assert b.get(f"/candidate/drafts/{did}").status_code==404
    assert hr.get("/candidate/drafts").status_code==403
    assert b.put(url,json=draft_body(cv)).status_code==404
    assert a.put(url,json=draft_body(cv)).status_code==409
    updated=a.put(url,json=draft_body(cv,expected_version=1,cover_letter="Güncel ön yazım ve proje katkılarım burada yer alır.")).json();assert updated["version"]==2
    assert b.delete(f"/candidate/drafts/{did}?expected_version=2").status_code==404
    submit={"request_id":str(uuid4()),"expected_version":2,"job_version":2}
    sent=a.post(f"/candidate/drafts/{did}/submit",json=submit);assert sent.status_code==200,sent.text
    application=sent.json();assert application["cover_letter"]==updated["cover_letter"]
    assert a.get(f"/candidate/applications/{application['id']}").json()["cover_letter"]==updated["cover_letter"]
    assert a.post(f"/candidate/drafts/{did}/submit",json=submit).json()["id"]==application["id"]
    assert a.get("/candidate/drafts").json()["items"]==[]
    assert len(a.get("/candidate/applications").json()["items"])==1
    assert b.post(f"/candidate/drafts/{did}/submit",json=submit).status_code==404
    assert a.post(f"/candidate/drafts/{did}/submit",json={**submit,"request_id":str(uuid4())}).status_code==409

def test_draft_deleted_cv_and_closed_job_are_not_silently_submitted(clients):
    hr,a,b=clients;jid=job(hr);cv=upload(a);saved=a.put(f"/candidate/jobs/{jid}/draft",json=draft_body(cv)).json()
    assert a.delete(f"/candidate/cvs/{cv}").status_code==200
    current=a.get(f"/candidate/drafts/{saved['id']}").json();assert current["cv_id"] is None and current["version"]==2
    assert a.post(f"/candidate/drafts/{saved['id']}/submit",json={"request_id":str(uuid4()),"expected_version":2,"job_version":2}).status_code==422
    gen=app.dependency_overrides[get_db]();db=next(gen);row=db.get(Job,jid);row.status="closed";row.title="Kurum içi başlık";db.commit();gen.close()
    current=a.get(f"/candidate/drafts/{saved['id']}").json();assert not current["available"] and current["job_title"]!="Kurum içi başlık"
    assert a.delete(f"/candidate/drafts/{saved['id']}?expected_version=1").status_code==409
    assert a.delete(f"/candidate/drafts/{saved['id']}?expected_version=2").status_code==200

def test_job_details_snapshot_deadline_and_rubric_permissions(clients):
    hr,a,b=clients;jid=job(hr)
    data=hr.get("/recruiter/jobs").json()[0]
    edit={key:data[key] for key in ("title","department","level","location","description","skills")}
    edit.update(request_id=str(uuid4()),status="published",expected_version=2,reason="İlan detayları ve başvuru koşulları güncellendi.",work_mode="hybrid",employment_type="full_time",preferred_skills=["Docker"],application_deadline=(date.today()+timedelta(days=10)).isoformat())
    changed=hr.patch(f"/jobs/{jid}",json=edit);assert changed.status_code==200,changed.text
    result=a.post("/applications",data={"job_id":jid,"job_version":3,"full_name":"Aday","email":"alice@example.com","cover_letter":"Ön yazı içeriği."},files={"cv":("cv.txt",CV_CONTENT.encode(),"text/plain")});assert result.status_code==200,result.text
    item=result.json();assert item["job_basis"]["preferred_skills"]==["Docker"] and item["job_basis"]["work_mode"]=="hybrid"
    rating={"request_id":str(uuid4()),"note":"Görüşmede API projesini ayrıntılı anlattı.","decision":"undecided","ratings":{"technical":{"score":4,"evidence":"API yetkilendirmesini örnek kodla açıkladı."}}}
    assert a.post(f"/applications/{item['id']}/reviews",json=rating).status_code==403
    saved=hr.post(f"/applications/{item['id']}/reviews",json=rating);assert saved.status_code==201,saved.text
    assert saved.json()["ratings"]["technical"]["score"]==4
    assert hr.post(f"/applications/{item['id']}/reviews",json=rating).json()["id"]==saved.json()["id"]
    for score in [0,6,True]:assert hr.post(f"/applications/{item['id']}/reviews",json={**rating,"request_id":str(uuid4()),"ratings":{"technical":{"score":score,"evidence":"Somut örnek ve gözlem kaydı."}}}).status_code==422
    assert hr.get(f"/applications/{item['id']}").json()["score"]==item["score"]
    assert a.put(f"/candidate/saved-jobs/{jid}").status_code==200
    gen=app.dependency_overrides[get_db]();db=next(gen);db.get(Job,jid).application_deadline=date.today()-timedelta(days=2);db.commit();gen.close()
    assert a.get("/jobs").json()==[]
    assert a.get("/candidate/saved-jobs?view=unavailable").json()["items"][0]["availability"]=="closed"
    assert hr.get("/stats").json()["jobs"]==0
    assert a.post(f"/jobs/{jid}/exam",json={"full_name":"Aday","email":"alice@example.com"}).status_code==409

def mail_config(monkeypatch):
    from app import accounts
    for key,value in {"SMTP_HOST":"mail.example.com","SMTP_FROM":"accounts@example.com","PUBLIC_APP_URL":"http://127.0.0.1:3000"}.items():monkeypatch.setenv(key,value)
    outbox=[];monkeypatch.setattr(accounts,"send_mail",lambda address,subject,body:outbox.append((address,subject,body)))
    return outbox

def token(outbox):return re.search(r"#token=([\w-]+)",outbox[-1][2]).group(1)

def test_email_service_absence_is_honest_and_password_change_revokes_sessions(clients,monkeypatch):
    hr,a,b=clients;monkeypatch.delenv("SMTP_HOST",raising=False)
    assert a.get("/account").json()["email_service_ready"] is False
    for email in ["alice@example.com","unknown@example.com"]:assert a.post("/auth/password/forgot",json={"email":email}).status_code==503
    assert a.post("/account/password",json={"current_password":"wrong","new_password":"Changed-Secure-Password!7"}).status_code==400
    assert a.get("/auth/me").status_code==200
    assert a.post("/account/password",json={"current_password":"Strong-Candidate-Password!7","new_password":"Changed-Secure-Password!7"}).status_code==200
    assert a.get("/auth/me").status_code==401
    assert a.post("/auth/login",json={"email":"alice@example.com","password":"Strong-Candidate-Password!7"}).status_code==401
    assert a.post("/auth/login",json={"email":"alice@example.com","password":"Changed-Secure-Password!7"}).status_code==200
    assert b.get("/auth/me").status_code==200

def test_one_use_reset_verify_expiry_and_generic_responses(clients,monkeypatch):
    hr,a,b=clients;outbox=mail_config(monkeypatch)
    known=a.post("/auth/password/forgot",json={"email":"alice@example.com"});secret=token(outbox)
    unknown=a.post("/auth/password/forgot",json={"email":"nobody@example.com"})
    assert known.json()==unknown.json() and "token" not in known.text
    assert a.post("/auth/email/verify",json={"token":secret}).status_code==400
    result=a.post("/auth/password/reset",json={"token":secret,"new_password":"New-Reset-Secure-Password!7"});assert result.status_code==200,result.text
    assert a.get("/auth/me").status_code==401
    assert a.post("/auth/password/reset",json={"token":secret,"new_password":"Other-Reset-Password!7"}).status_code==400
    assert a.post("/auth/login",json={"email":"alice@example.com","password":"New-Reset-Secure-Password!7"}).status_code==200
    assert a.post("/account/email/verify-request").status_code==200
    verification=token(outbox);assert a.post("/auth/email/verify",json={"token":verification}).status_code==200
    assert a.get("/account").json()["email_verified"] is True
    assert a.post("/auth/email/verify",json={"token":verification}).status_code==400
    a.post("/auth/password/forgot",json={"email":"bob@example.com"});expired=token(outbox)
    gen=app.dependency_overrides[get_db]();db=next(gen);row=db.query(AccountAction).filter(AccountAction.purpose=="reset",AccountAction.consumed_at.is_(None)).one();row.expires_at=datetime.utcnow()-timedelta(seconds=1);db.commit();gen.close()
    assert b.post("/auth/password/reset",json={"token":expired,"new_password":"Expired-Link-Password!7"}).status_code==400

def test_calendar_ownership_escaping_folding_and_cancellation(clients):
    hr,a,b=clients;aid=submitted(hr,a);body=booking(title="Teknik, görüşme; değerlendirme",instructions="Birinci satır\nİkinci satır "+"Örnek "*30)
    result=hr.post(f"/applications/{aid}/interviews",json=body);assert result.status_code==200,result.text
    iid=result.json()["id"];path=f"/applications/{aid}/interviews/{iid}/calendar"
    assert b.get(path).status_code==404
    calendar=a.get(path);assert calendar.status_code==200 and "text/calendar" in calendar.headers["content-type"]
    assert "STATUS:CONFIRMED" in calendar.text and "\\," in calendar.text and "\\;" in calendar.text and "\\n" in calendar.text
    assert all(len(line.encode())<=75 for line in calendar.text.split("\r\n"))
    uid=re.search(r"UID:(.+)\r\n",calendar.text).group(1)
    assert hr.post(f"/applications/{aid}/interviews/{iid}/cancel",json={"request_id":str(uuid4()),"expected_version":1,"reason":"Adayla görüşülerek oturum iptal edildi."}).status_code==200
    cancelled=a.get(path).text;assert "STATUS:CANCELLED" in cancelled and f"UID:{uid}" in cancelled and "SEQUENCE:2" in cancelled

def test_reports_role_filters_and_measured_waits(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    assert a.get("/recruiter/reports").status_code==403
    report=hr.get("/recruiter/reports");assert report.status_code==200,report.text
    assert report.json()["total_applications"]==1
    assert report.json()["stages"][0]["measured_wait_count"]==1
    assert hr.get("/recruiter/reports?start=2026-12-20&end=2026-12-01").status_code==422
    assert hr.get("/recruiter/reports?job_id=2147483647").json()["total_applications"]==0
    assert hr.patch(f"/applications/{aid}/stage",json={"request_id":str(uuid4()),"expected_stage":"basvuru","stage":"mulakat","reason":"Görüşme için teknik deneyim ayrıntılı incelenecek."}).status_code==200
    report=hr.get("/recruiter/reports").json();assert report["stages"][0]["completed_transitions"]==1
    assert next(stage for stage in report["stages"] if stage["stage"]=="mulakat")["measured_wait_count"]==1
    assert report["jobs"][0]["active"]==1
    assert report["jobs"][0]["interviews"]==1
    assert hr.patch(f"/applications/{aid}/stage",json={"request_id":str(uuid4()),"expected_stage":"mulakat","stage":"teklif","reason":"Değerlendirmeler tamamlandı, aday için teklif hazırlandı."}).status_code==200
    result=hr.get("/recruiter/reports").json()
    assert result["jobs"][0]["active"]==0 and result["jobs"][0]["interviews"]==0
    assert result["jobs"][0]["offers"]==1
