import json
from uuid import uuid4
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients
from test_interviews import submitted,booking
from test_messages import send
from test_withdrawals import body as withdrawal_body


def alerts(client,kind="all"):
    response=client.get(f"/notifications?kind={kind}");assert response.status_code==200,response.text
    return response.json()


def test_message_notifications_are_private_and_not_message_read_receipts(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    assert a.get("/notifications/unread-count").json()=={"unread_count":0,"latest_id":0,"unread_by_kind":{}}
    request_id=str(uuid4());message=send(hr,aid,"İK tarafından paylaşılan özel mesaj içeriği.",request_id).json()
    page=alerts(a);assert page["unread_count"]==1 and len(page["items"])==1
    item=page["items"][0];assert item["kind"]=="message" and item["href"]==f"/aday/basvurular/{aid}#mesajlar"
    assert message["body"] not in json.dumps(item,ensure_ascii=False)
    assert not any(key in item for key in ("user_id","recipient_role","event_key"))
    assert alerts(b)["items"]==[] and alerts(hr)["items"]==[]
    assert send(hr,aid,message["body"],request_id).status_code==200
    assert len(alerts(a)["items"])==1
    assert b.put(f"/notifications/{item['id']}/read").status_code==404
    marked=a.put(f"/notifications/{item['id']}/read").json();assert marked["unread_count"]==0
    assert a.put(f"/notifications/{item['id']}/read").json()["read_at"]==marked["read_at"]
    assert hr.get(f"/applications/{aid}/messages").json()["items"][0]["read_by_recipient"] is False
    assert a.get("/notifications?view=unread").json()["items"]==[]
    assert len(alerts(a)["items"])==1
    send(a,aid,"Aday tarafından gelen yanıt.")
    staff=alerts(hr)["items"];assert len(staff)==1 and staff[0]["href"]==f"/ik/aday/{aid}#mesajlar"
    assert alerts(a)["unread_count"]==0


def test_stage_notifications_hide_internal_reason_and_deduplicate_retries(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    body={"stage":"on_eleme","expected_stage":"basvuru","reason":"GİZLİ İK değerlendirme gerekçesi: yalnızca kurum içi notlar.","request_id":str(uuid4())}
    assert hr.patch(f"/applications/{aid}/stage",json=body).status_code==200
    assert hr.patch(f"/applications/{aid}/stage",json=body).status_code==200
    page=alerts(a,"stage");assert len(page["items"])==1
    item=page["items"][0];assert "Ön değerlendirme" in item["body"]
    assert "GİZLİ" not in json.dumps(page,ensure_ascii=False) and body["reason"] not in json.dumps(page,ensure_ascii=False)
    assert item["href"].endswith("#basvuru-durumu")
    assert hr.patch(f"/applications/{aid}/stage",json={**body,"request_id":str(uuid4()),"stage":"mulakat"}).status_code==409
    assert len(alerts(a,"stage")["items"])==1 and alerts(b)["items"]==[]


def test_interview_alerts_and_withdrawal_do_not_duplicate_automatic_cancellations(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/applications/{aid}/interviews";scheduled=booking()
    item=hr.post(url,json=scheduled).json();assert len(alerts(a,"interview")["items"])==1
    assert hr.post(url,json=scheduled).status_code==200
    assert len(alerts(a,"interview")["items"])==1
    updated={**scheduled,"request_id":str(uuid4()),"expected_version":1,"reason":"Görüşme hazırlık bilgileri güncellendi.","instructions":"Yeni hazırlık notu."}
    assert hr.patch(f"{url}/{item['id']}",json=updated).status_code==200
    assert hr.patch(f"{url}/{item['id']}",json=updated).status_code==200
    assert len(alerts(a,"interview")["items"])==2
    before=len(alerts(a)["items"]);request=withdrawal_body()
    assert a.post(f"/candidate/applications/{aid}/withdraw",json=request).status_code==200
    assert a.post(f"/candidate/applications/{aid}/withdraw",json=request).status_code==200
    assert len(alerts(a)["items"])==before
    staff=alerts(hr);assert len(staff["items"])==1 and staff["items"][0]["kind"]=="withdrawal"
    assert staff["items"][0]["href"]==f"/ik/aday/{aid}#geri-cekme"
    assert alerts(b)["items"]==[]


def test_submitted_assessment_notifies_hr_but_self_practice_does_not(clients):
    hr,a,b=clients;aid=submitted(hr,a);exam=hr.post(f"/applications/{aid}/exam").json()
    a.post(f"/exams/{exam['id']}/start")
    assert a.post(f"/exams/{exam['id']}/submit",json={"answers":[]}).status_code==200
    item=alerts(hr,"assessment")["items"][0];assert item["href"]==f"/ik/aday/{aid}#degerlendirme"
    assert a.post(f"/exams/{exam['id']}/submit",json={"answers":[]}).status_code==409
    assert len(alerts(hr,"assessment")["items"])==1
    jid=a.get(f"/candidate/applications/{aid}").json()["job_id"]
    practice=a.post(f"/jobs/{jid}/exam",json={"full_name":"Alice Candidate","email":"alice@example.com"}).json()
    a.post(f"/exams/{practice['id']}/start");assert a.post(f"/exams/{practice['id']}/submit",json={"answers":[]}).status_code==200
    assert len(alerts(hr,"assessment")["items"])==1


def test_bulk_read_uses_snapshot_cutoff_and_pagination_is_owner_bound(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    for i in range(5):assert send(hr,aid,f"Bildirim mesajı {i}").status_code==200
    first=a.get("/notifications?limit=2").json();assert len(first["items"])==2 and first["next_cursor"]
    older=a.get(f"/notifications?limit=2&before_id={first['next_cursor']}").json()
    assert len(older["items"])==2 and not ({i["id"] for i in first["items"]}&{i["id"] for i in older["items"]})
    cutoff=first["latest_id"]
    assert send(hr,aid,"Görüntüleme sonrasında gelen yeni bildirim.").status_code==200
    assert b.post("/notifications/read",json={"through_id":cutoff}).status_code==404
    result=a.post("/notifications/read",json={"through_id":cutoff});assert result.status_code==200,result.text
    assert result.json()["unread_count"]==1
    unread=a.get("/notifications?view=unread").json()["items"];assert len(unread)==1 and unread[0]["id"]>cutoff
    assert a.post("/notifications/read",json={"through_id":cutoff}).json()["unread_count"]==1
    assert a.get("/notifications?view=invalid").status_code==422
    assert a.get("/notifications?kind=private").status_code==422
    assert a.get("/notifications?limit=51").status_code==422
    assert a.put("/notifications/2147483648/read").status_code==404
    assert a.post("/notifications/read",json={"through_id":True}).status_code==422
    assert a.post("/notifications/read",json={"through_id":cutoff,"user_id":99}).status_code==422
    assert a.put(f"/notifications/{cutoff}/read",headers={"Origin":"https://foreign.example"}).status_code==403
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anon:
        assert anon.get("/notifications").status_code==401
        assert anon.get("/notifications/unread-count").status_code==401
        assert anon.put(f"/notifications/{cutoff}/read").status_code==401
    # Even a previously delivered alert is hidden if application access is removed.
    from app.database import get_db
    from app.models import Application
    gen=app.dependency_overrides[get_db]();db=next(gen);db.get(Application,aid).candidate_user_id=None;db.commit();gen.close()
    assert alerts(a)["items"]==[] and a.get("/notifications/unread-count").json()["unread_count"]==0
    assert a.put(f"/notifications/{cutoff}/read").status_code==404


def test_notification_failure_rolls_back_source_message(clients):
    hr,a,b=clients;aid=submitted(hr,a);request_id=str(uuid4())
    from sqlalchemy import event
    from sqlalchemy.exc import IntegrityError
    from app.models import Notification
    def fail(*args):raise IntegrityError("forced notification failure",{},Exception("test"))
    event.listen(Notification,"before_insert",fail)
    try:assert send(hr,aid,"Kayıt hatasında yarım kalmaması gereken mesaj.",request_id).status_code==409
    finally:event.remove(Notification,"before_insert",fail)
    assert a.get(f"/applications/{aid}/messages").json()["items"]==[]
    assert alerts(a)["items"]==[]
    assert send(hr,aid,"Kayıt hatasında yarım kalmaması gereken mesaj.",request_id).status_code==200
    assert len(alerts(a)["items"])==1


def test_hr_fanout_has_independent_reads_and_changed_roles_hide_old_alerts(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    from app.database import get_db
    from app.models import User
    from app.security import hash_password
    gen=app.dependency_overrides[get_db]();db=next(gen)
    db.add(User(name="İkinci İK",email="notification-hr@example.com",role="recruiter",password_hash=hash_password("Notification-Staff-Password!7")));db.commit();gen.close()
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
        assert second.post("/auth/login",json={"email":"notification-hr@example.com","password":"Notification-Staff-Password!7"}).status_code==200
        assert send(a,aid).status_code==200
        first_alert=alerts(hr)["items"][0];other_alert=alerts(second)["items"][0]
        assert first_alert["id"]!=other_alert["id"]
        assert hr.put(f"/notifications/{other_alert['id']}/read").status_code==404
        assert hr.put(f"/notifications/{first_alert['id']}/read").status_code==200
        assert alerts(second)["unread_count"]==1
        assert send(hr,aid,"Aday hesabına yönelik mesaj.").status_code==200
        assert alerts(a)["unread_count"]==1
        gen=app.dependency_overrides[get_db]();db=next(gen);user=db.query(User).filter(User.email=="alice@example.com").one();user.role="recruiter";db.commit();gen.close()
        assert alerts(a)["items"]==[]
