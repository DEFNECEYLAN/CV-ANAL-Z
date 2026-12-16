from uuid import uuid4
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients
from test_interviews import submitted


def send(client,application_id,text="Görüşme öncesinde hazırlamam gereken bir belge var mı?",request_id=None):
    return client.post(f"/applications/{application_id}/messages",json={"request_id":request_id or str(uuid4()),"body":text})


def test_two_way_messages_and_explicit_per_message_read_receipts(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/applications/{aid}/messages"
    first=send(a,aid);assert first.status_code==200,first.text
    message=first.json()
    assert message["sender_name"]=="alice" and message["sender_role"]=="candidate" and message["is_own"]
    assert message["read_by_recipient"] is False
    second=send(a,aid,"Proje bağlantımı da paylaşabilirim.").json()
    assert hr.get(url).json()["items"][0]["read_by_me"] is False
    # Merely fetching a conversation never creates a read receipt.
    assert a.get(url).json()["items"][0]["read_by_recipient"] is False
    result=hr.post(url+"/read",json={"message_ids":[message["id"]]});assert result.status_code==200
    assert result.json()["read_ids"]==[message["id"]]
    receipts=a.get(url,params={"tracked_ids":message["id"]}).json()
    assert receipts["receipts"]==[{"id":message["id"],"read_by_me":True,"read_by_recipient":True}]
    assert receipts["items"][1]["read_by_recipient"] is False
    reply=send(hr,aid,"Lütfen proje sunumunuzu ve API tasarım notlarınızı hazırlayın.").json()
    assert reply["sender_role"]=="recruiter" and not reply["read_by_recipient"]
    assert a.post(url+"/read",json={"message_ids":[reply["id"],reply["id"]]}).status_code==200
    assert hr.get(url).json()["items"][-1]["read_by_recipient"] is True
    assert hr.post(url+"/read",json={"message_ids":[message["id"]]}).status_code==200
    from app.database import get_db
    from app.models import MessageRead
    generator=app.dependency_overrides[get_db]();db=next(generator)
    assert db.query(MessageRead).count()==2
    generator.close()
    assert a.get(f"/candidate/applications/{aid}").json()["stage"]=="basvuru"
    assert not any(key in message for key in ("sender_id","request_id","candidate_user_id"))


def test_message_ownership_identity_and_read_permissions(clients):
    hr,a,b=clients;aid=submitted(hr,a);bid=submitted(hr,b);url=f"/applications/{aid}/messages"
    message=send(a,aid).json();foreign=send(b,bid).json()
    for method,path,kwargs in [("get",url,{}),("post",url,{"json":{"request_id":str(uuid4()),"body":"Yetkisiz mesaj."}}),("post",url+"/read",{"json":{"message_ids":[message["id"]]}})]:
        assert getattr(b,method)(path,**kwargs).status_code==404
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
            assert getattr(anonymous,method)(path,**kwargs).status_code==401
    assert a.post(url,json={"request_id":str(uuid4()),"body":"Sahte gönderen denemesi.","sender_role":"recruiter"}).status_code==422
    assert a.post(url+"/read",json={"message_ids":[message["id"],foreign["id"]]}).status_code==404
    assert a.get(url,params={"tracked_ids":foreign["id"]}).status_code==404
    assert a.patch(url+f"/{message['id']}",json={"body":"Değiştir"}).status_code in (404,405)
    assert a.delete(url+f"/{message['id']}").status_code in (404,405)
    assert b.get(f"/applications/{aid}/messages?before_id={message['id']}").status_code==404
    assert a.post(url,headers={"Origin":"https://foreign.example"},json={"request_id":str(uuid4()),"body":"CSRF denemesi"}).status_code==403


def test_message_validation_replay_rate_limit_and_plain_text(clients):
    hr,a,b=clients;aid=submitted(hr,a);url=f"/applications/{aid}/messages";rid=str(uuid4())
    text="<script>window.compromised=true</script>\nSQL & Python < 100"
    result=send(a,aid,"  "+text+"  ",rid);assert result.status_code==200
    assert result.json()["body"]==text
    assert send(a,aid,text,rid).json()["id"]==result.json()["id"]
    assert send(a,aid,"Farklı içerik",rid).status_code==409
    for body in ("", "   ","x"*4001,"Deneme\x00mesajı"):
        assert send(a,aid,body).status_code==422
    assert a.post(url+"/read",json={"message_ids":[]}).status_code==422
    assert a.post(url+"/read",json={"message_ids":[True]}).status_code==422
    assert a.post(url+"/read",json={"message_ids":[result.json()["id"]]*51}).status_code==422
    assert a.get(url+"?before_id=1&after_id=1").status_code==422
    assert a.get(url+"?limit=0").status_code==422
    assert a.get(url+"?tracked_ids=-1").status_code==422
    for i in range(19):assert send(a,aid,f"Ek mesaj {i}").status_code==200
    limited=send(a,aid,"Sınırı aşan mesaj")
    assert limited.status_code==429 and limited.headers["retry-after"]=="60"
    assert send(a,aid,text,rid).status_code==200
    assert send(hr,aid,"Diğer taraf yanıt verebilir.").status_code==200


def test_message_cursor_order_and_application_isolation(clients):
    hr,a,b=clients;aid=submitted(hr,a);another=submitted(hr,a);url=f"/applications/{aid}/messages"
    ids=[]
    for i in range(7):ids.append(send(a,aid,f"Mesaj sırası {i}").json()["id"])
    hidden=send(a,another,"Başka başvurunun mesajı").json()
    start=a.get(url+"?after_id=0&limit=3").json()
    assert [m["id"] for m in start["items"]]==ids[:3] and start["newer_cursor"]==ids[2]
    first=a.get(url+"?limit=3").json();assert [m["id"] for m in first["items"]]==ids[4:]
    older=a.get(url,params={"limit":3,"before_id":first["older_cursor"]}).json()
    assert [m["id"] for m in older["items"]]==ids[1:4]
    oldest=a.get(url,params={"limit":3,"before_id":older["older_cursor"]}).json()
    assert [m["id"] for m in oldest["items"]]==ids[:1] and oldest["older_cursor"] is None
    newer=a.get(url,params={"limit":3,"after_id":ids[0]}).json()
    assert [m["id"] for m in newer["items"]]==ids[1:4] and newer["newer_cursor"]==ids[3]
    last=a.get(url,params={"limit":3,"after_id":newer["newer_cursor"]}).json()
    assert [m["id"] for m in last["items"]]==ids[4:] and last["newer_cursor"] is None
    assert a.get(url,params={"tracked_ids":hidden["id"]}).status_code==404
    assert send(a,another,"Farklı başvuruya anahtar kullanımı",request_id=str(uuid4())).status_code==200


def test_legacy_application_without_candidate_account_cannot_send(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    from app.database import get_db
    from app.models import Application
    generator=app.dependency_overrides[get_db]();db=next(generator);item=db.get(Application,aid);item.candidate_user_id=None;db.commit();generator.close()
    assert hr.get(f"/applications/{aid}/messages").json()["can_send"] is False
    assert send(hr,aid).status_code==409
    assert a.get(f"/applications/{aid}/messages").status_code==404


def test_concurrent_retries_create_one_message_and_one_read_receipt(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base,get_db
    from app.models import User,Job,Application,ApplicationMessage,MessageRead,Notification
    from app.security import hash_password
    from app.main import _buckets
    engine=create_engine(f"sqlite:///{(tmp_path/'messages.db').as_posix()}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine);factory=sessionmaker(engine)
    def override():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=override;_buckets.clear()
    try:
        with factory() as db:
            candidate=User(name="Concurrent Candidate",email="parallel-candidate@example.com",role="candidate",password_hash=hash_password("Concurrent-Message-Password!7"))
            hr=User(name="Concurrent Recruiter",email="parallel-hr@example.com",role="recruiter",password_hash=hash_password("Concurrent-Message-Password!7"))
            job=Job(title="Backend Developer",department="Engineering",level="Junior",description="Backend development",skills_json='["Python"]',status="published")
            db.add_all([candidate,hr,job]);db.flush()
            application=Application(job_id=job.id,candidate_user_id=candidate.id,full_name=candidate.name,email=candidate.email,cv_filename="cv.txt",cv_text="Python servis geliştirme deneyimi.")
            db.add(application);db.commit();aid=application.id
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as first,TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
            for client in (first,second):
                assert client.post("/auth/login",json={"email":"parallel-hr@example.com","password":"Concurrent-Message-Password!7"}).status_code==200
            barrier=Barrier(2);rid=str(uuid4())
            def submit(client):
                barrier.wait(timeout=10);return send(client,aid,"Aynı mesajın eşzamanlı yeniden gönderimi.",rid)
            with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(submit,[first,second]))
            assert [response.status_code for response in results]==[200,200]
            assert results[0].json()["id"]==results[1].json()["id"]
            message_id=results[0].json()["id"]
            for client in (first,second):
                assert client.post("/auth/login",json={"email":"parallel-candidate@example.com","password":"Concurrent-Message-Password!7"}).status_code==200
            barrier=Barrier(2)
            def read(client):
                barrier.wait(timeout=10);return client.post(f"/applications/{aid}/messages/read",json={"message_ids":[message_id]}).status_code
            with ThreadPoolExecutor(max_workers=2) as pool:assert list(pool.map(read,[first,second]))==[200,200]
            with factory() as db:
                assert db.query(ApplicationMessage).count()==1
                assert db.query(MessageRead).count()==1
                assert db.query(Notification).count()==1
    finally:
        app.dependency_overrides.clear();engine.dispose()
