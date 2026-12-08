import json
from uuid import uuid4
from datetime import datetime,timedelta
from test_security import clients
from test_interviews import submitted,booking

def setup(clients):
    hr,a,b=clients;aid=submitted(hr,a);body=booking(purpose="project");item=hr.post(f"/applications/{aid}/interviews",json=body).json()
    return hr,a,b,aid,item,body,f"/applications/{aid}/interviews/{item['id']}"

def reply(**kw):return {"request_id":str(uuid4()),"expected_version":1,"expected_reply_id":None,"answer":"confirmed",**kw}
def sheet(**kw):return {"request_id":str(uuid4()),"expected_version":0,"questions":[{"id":str(uuid4()),"prompt":"API projenizi ve katkınızı anlatır mısınız?","note":"İK için özel gözlem."}],"notes":"Yalnızca İK ekibinin değerlendirme notu.",**kw}

def test_attendance_privacy_replay_stale_reply_and_notification(clients):
    hr,a,b,aid,item,body,url=setup(clients);data=reply()
    assert b.post(url+"/attendance",json=data).status_code==404
    assert hr.post(url+"/attendance",json=data).status_code==403
    saved=a.post(url+"/attendance",json=data);assert saved.status_code==200,saved.text
    first=saved.json()["attendance"];assert first["answer"]=="confirmed"
    assert a.post(url+"/attendance",json=data).json()["attendance"]["id"]==first["id"]
    assert a.post(url+"/attendance",json=reply()).status_code==409
    assert a.post(url+"/attendance",json=reply(answer="reschedule_requested",expected_reply_id=first["id"],reason="kısa")).status_code==422
    moved=a.post(url+"/attendance",json=reply(answer="reschedule_requested",expected_reply_id=first["id"],reason="Ders saatimle çakıştığı için başka bir saat rica ediyorum.",preferred_slot="Çarşamba öğleden sonra"));assert moved.status_code==200,moved.text
    assert moved.json()["starts_at"]==item["starts_at"] and moved.json()["version"]==1
    assert hr.get(f"/applications/{aid}/interviews").json()["items"][0]["attendance"]["answer"]=="reschedule_requested"
    assert len(hr.get("/notifications?kind=interview").json()["items"])==2
    assert b.get(f"/applications/{aid}/interviews").status_code==404

def test_reschedule_requires_fresh_confirmation_and_old_or_cancelled_version_is_rejected(clients):
    hr,a,b,aid,item,body,url=setup(clients);original=reply();assert a.post(url+"/attendance",json=original).status_code==200
    update={**body,"request_id":str(uuid4()),"expected_version":1,"starts_at":(datetime.fromisoformat(body["starts_at"])+timedelta(days=1)).isoformat(),"reason":"Adayın talebi doğrultusunda görüşme yeniden planlandı."}
    update.pop("purpose")
    changed=hr.patch(url,json=update);assert changed.status_code==200,changed.text
    assert changed.json()["attendance"] is None and changed.json()["purpose"]=="project"
    assert a.post(url+"/attendance",json=original).status_code==409
    assert a.post(url+"/attendance",json=reply()).status_code==409
    assert a.post(url+"/attendance",json=reply(expected_version=2)).status_code==200
    cancelled=hr.post(url+"/cancel",json={"request_id":str(uuid4()),"expected_version":2,"reason":"Görüşmenin iptal edilmesi kararlaştırıldı."});assert cancelled.status_code==200
    assert a.post(url+"/attendance",json=reply(expected_version=3)).status_code==409

def test_private_worksheet_versioning_replay_and_no_candidate_leak(clients):
    hr,a,b,aid,item,body,url=setup(clients);data=sheet()
    assert hr.get(url+"/worksheet").json()["worksheet"]["version"]==0
    for client in [a,b]:
        assert client.get(url+"/worksheet").status_code==403
        assert client.put(url+"/worksheet",json=data).status_code==403
        assert client.get(url+"/worksheet/history").status_code==403
    assert hr.put(url+"/worksheet",json={**data,"author_id":999}).status_code==422
    saved=hr.put(url+"/worksheet",json=data);assert saved.status_code==200,saved.text
    assert saved.json()["version"]==1
    assert hr.put(url+"/worksheet",json=data).json()==saved.json()
    assert hr.put(url+"/worksheet",json=sheet()).status_code==409
    assert hr.put(url+"/worksheet",json=sheet(expected_version=1,notes="Yeni değerlendirme gözlemi.")).json()["version"]==2
    history=hr.get(url+"/worksheet/history").json()["items"];assert [x["version"] for x in history]==[2,1]
    assert history[1]["notes"]==data["notes"]
    public=[a.get(f"/applications/{aid}/interviews").json(),a.get(url+"/history").json(),a.get(f"/candidate/applications/{aid}").json(),a.get("/notifications").json()]
    assert data["notes"] not in json.dumps(public,ensure_ascii=False) and data["questions"][0]["note"] not in json.dumps(public,ensure_ascii=False)
    assert hr.get(f"/applications/{aid}").json()["stage"]=="basvuru"
    assert a.get(f"/applications/{aid}/interviews").json()["items"][0]["version"]==1
    assert hr.put(url+"/worksheet",json=sheet(expected_version=2,questions=[data["questions"][0]]*2)).status_code==422

def test_withdrawal_blocks_new_attendance_but_preserves_private_notes(clients):
    hr,a,b,aid,item,body,url=setup(clients);assert hr.put(url+"/worksheet",json=sheet()).status_code==200
    withdrawn=a.post(f"/candidate/applications/{aid}/withdraw",json={"request_id":str(uuid4()),"expected_stage":"basvuru","reason":"Başvurumu kişisel planım nedeniyle geri çekiyorum."});assert withdrawn.status_code==200,withdrawn.text
    assert a.post(url+"/attendance",json=reply()).status_code==409
    assert hr.get(url+"/worksheet").json()["worksheet"]["version"]==1
    assert hr.get(url+"/worksheet").json()["interview"]["status"]=="cancelled"
