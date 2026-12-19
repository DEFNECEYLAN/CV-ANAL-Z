from uuid import uuid4
from datetime import date,timedelta
from fastapi.testclient import TestClient
from app.main import app
from test_security import clients
from test_interviews import submitted


def payload(**changes):
    return {"request_id":str(uuid4()),"expected_version":0,"headline":"Backend geliştirici","location":"İstanbul","summary":"Python ile kurumsal iş süreçlerine yönelik servisler geliştiriyorum.","github_url":"https://github.com/candidate","portfolio_url":"https://portfolio.example.com/","share_with_recruiters":False,
            "projects":[{"id":str(uuid4()),"title":"Envanter Servisi","role":"Backend geliştirme","description":"Envanter hareketlerini izleyen API ve yetkilendirme katmanını geliştirdim.","technologies":["Python","SQL","python"],"repository_url":"https://github.com/candidate/inventory","live_url":"https://inventory.example.com/"}],
            "certificates":[{"id":str(uuid4()),"title":"Veritabanı Tasarımı","issuer":"Mesleki Eğitim Kurumu","issued_on":"2025-01-10","credential_url":"https://credentials.example.com/database"}],
            "languages":[{"id":str(uuid4()),"name":"İngilizce","level":"B2"}],**changes}


def test_profile_is_private_until_shared_and_does_not_change_application(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    initial=a.get("/candidate/profile").json();assert initial["version"]==0 and initial["share_with_recruiters"] is False
    from app.database import get_db
    from app.models import CandidateProfile,ProfileRevision
    gen=app.dependency_overrides[get_db]();db=next(gen);assert db.query(CandidateProfile).count()==0;gen.close()
    application=hr.get(f"/applications/{aid}").json()
    body=payload();saved=a.put("/candidate/profile",json=body);assert saved.status_code==200,saved.text
    profile=saved.json();assert profile["candidate_name"]=="Alice" and profile["version"]==1
    assert profile["projects"][0]["technologies"]==["Python","SQL"]
    assert profile["languages"]==body["languages"]
    hidden=hr.get(f"/applications/{aid}/profile").json();assert hidden=={"profile":None,"reason":"not_shared"}
    assert a.put("/candidate/profile",json=body).json()["version"]==1
    assert b.get("/candidate/profile").json()["version"]==0
    assert b.get("/candidate/profile").json()["languages"]==[]
    shared=a.put("/candidate/profile",json={**body,"request_id":str(uuid4()),"expected_version":1,"share_with_recruiters":True}).json()
    exposed=hr.get(f"/applications/{aid}/profile").json();assert exposed["profile"]==shared and exposed["reason"] is None
    assert "candidate_user_id" not in exposed["profile"] and "request_id" not in exposed["profile"]
    revoked=a.put("/candidate/profile",json={**body,"request_id":str(uuid4()),"expected_version":2}).json()
    assert revoked["version"]==3
    assert hr.get(f"/applications/{aid}/profile").json()["profile"] is None
    assert hr.get(f"/applications/{aid}").json()==application
    gen=app.dependency_overrides[get_db]();db=next(gen);assert db.query(ProfileRevision).count()==3;gen.close()


def test_profile_role_csrf_and_application_bound_visibility(clients):
    hr,a,b=clients;aid=submitted(hr,a);bid=submitted(hr,b);body=payload(share_with_recruiters=True)
    assert a.put("/candidate/profile",json=body).status_code==200
    assert hr.get("/candidate/profile").status_code==403
    assert hr.put("/candidate/profile",json=payload()).status_code==403
    for user in (a,b):assert user.get(f"/applications/{aid}/profile").status_code==403
    assert hr.get(f"/applications/{bid}/profile").json()["profile"] is None
    assert hr.get("/applications/2147483648/profile").status_code==404
    with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as anonymous:
        assert anonymous.get("/candidate/profile").status_code==401
        assert anonymous.put("/candidate/profile",json=payload()).status_code==401
        assert anonymous.get(f"/applications/{aid}/profile").status_code==401
    assert a.put("/candidate/profile",headers={"Origin":"https://attacker.example"},json=payload(expected_version=1)).status_code==403
    assert a.put("/candidate/profile",headers={"X-CVDoJo-Request":""},json=payload(expected_version=1)).status_code==403
    assert a.put("/candidate/profile",json={**payload(expected_version=1),"candidate_user_id":999}).status_code==422
    preflight=a.options("/candidate/profile",headers={"Origin":"http://127.0.0.1:3000","Access-Control-Request-Method":"PUT","Access-Control-Request-Headers":"Content-Type,X-CVDoJo-Request"})
    assert preflight.status_code==200 and "PUT" in preflight.headers["access-control-allow-methods"]


def test_profile_stale_versions_idempotency_and_item_removal(clients):
    hr,a,b=clients;body=payload();first=a.put("/candidate/profile",json=body).json()
    assert first["version"]==1
    assert a.put("/candidate/profile",json={**body,"request_id":str(uuid4())}).status_code==409
    assert a.put("/candidate/profile",json={**body,"summary":"Farklı içerik"}).status_code==409
    assert b.put("/candidate/profile",json=body).status_code==409
    cleared=a.put("/candidate/profile",json=payload(expected_version=1,projects=[],certificates=[])).json()
    assert cleared["version"]==2 and cleared["projects"]==[] and cleared["certificates"]==[]
    assert a.put("/candidate/profile",json=body).json()["version"]==2
    assert a.get("/candidate/profile").json()==cleared


def test_profile_limits_links_dates_and_plain_text(clients):
    hr,a,b=clients;body=payload()
    invalid=[{"github_url":"https://not-github.example/user"},{"portfolio_url":"https://portfolio.example/"+"é"*600},{"github_url":"javascript:alert(1)"},{"portfolio_url":"http://example.com"},{"portfolio_url":"https://user:password@example.com"},{"github_url":"https://example.com/ bad"},
             {"share_with_recruiters":1},{"expected_version":True},{"headline":"x"*161},{"summary":"x"*2001},{"summary":"Bad\x00text"},
             {"projects":[body["projects"][0]]*11},{"projects":[body["projects"][0]]*2},
             {"projects":[{**body["projects"][0],"technologies":["x"]*13}]},
             {"projects":[{**body["projects"][0],"description":"Kısa"}]},
             {"projects":[{**body["projects"][0],"live_url":"data:text/html,hello"}]},
             {"certificates":[{**body["certificates"][0],"issued_on":(date.today()+timedelta(days=3)).isoformat()}]},
             {"certificates":[{**body["certificates"][0],"credential_url":"file:///secret"}]},
             {"certificates":[{**body["certificates"][0],"verified":True}]}]
    for change in invalid:
        result=a.put("/candidate/profile",json={**body,**change});assert result.status_code==422,(change,result.text)
    text='<script>window.profileXss=true</script>'
    assert a.put("/candidate/profile",json={**body,"summary":text}).json()["summary"]==text


def test_shared_profile_tracks_current_data_and_legacy_applications(clients):
    hr,a,b=clients;aid=submitted(hr,a);body=payload(share_with_recruiters=True)
    a.put("/candidate/profile",json=body)
    next_body={**body,"request_id":str(uuid4()),"expected_version":1,"headline":"Güncel Backend Profili"}
    assert a.put("/candidate/profile",json=next_body).status_code==200
    assert hr.get(f"/applications/{aid}/profile").json()["profile"]["headline"]==next_body["headline"]
    from app.database import get_db
    from app.models import Application
    gen=app.dependency_overrides[get_db]();db=next(gen);db.get(Application,aid).candidate_user_id=None;db.commit();gen.close()
    assert hr.get(f"/applications/{aid}/profile").json()=={"profile":None,"reason":"unlinked"}


def test_profile_language_validation_update_and_removal(clients):
    hr,a,b=clients;body=payload();language=body["languages"][0]
    invalid=[
        [{**language,"level":"advanced"}],
        [{**language,"name":""}],
        [{**language,"name":"x"*61}],
        [{**language,"name":"İngilizce\nAlmanca"}],
        [{**language,"level":""}],
        [{**language,"verified":True}],
        [language,{**language,"id":str(uuid4()),"name":"İNGİLİZCE"}],
        [language,{**language,"name":"Almanca"}],
        [{**language,"id":body["projects"][0]["id"]}],
        [{"id":str(uuid4()),"name":f"Dil {index}","level":"A1"} for index in range(11)],
    ]
    for languages in invalid:
        result=a.put("/candidate/profile",json={**body,"languages":languages})
        assert result.status_code==422,result.text
    body["languages"]=[{**language,"name":" İngilizce "},{"id":str(uuid4()),"name":"Türkçe","level":"native"}]
    result=a.put("/candidate/profile",json=body)
    assert result.status_code==200,result.text
    saved=result.json();assert saved["languages"][0]["name"]=="İngilizce"
    assert saved["languages"][1]["level"]=="native"
    assert a.get("/candidate/profile").json()["languages"]==saved["languages"]
    assert a.put("/candidate/profile",json=body).json()["version"]==1
    updated=a.put("/candidate/profile",json={**body,"request_id":str(uuid4()),"expected_version":1,"languages":[{**language,"level":"C1"}]}).json()
    assert updated["languages"][0]["level"]=="C1" and len(updated["languages"])==1
    assert a.put("/candidate/profile",json={**body,"request_id":str(uuid4()),"expected_version":1}).status_code==409
    cleared=a.put("/candidate/profile",json={**body,"request_id":str(uuid4()),"expected_version":2,"languages":[]}).json()
    assert cleared["languages"]==[] and cleared["version"]==3


def test_legacy_profile_and_request_receipt_gain_empty_languages_without_data_loss(clients):
    import json
    from app.database import get_db
    from app.models import CandidateProfile,ProfileRevision
    hr,a,b=clients;body=payload(languages=[])
    assert a.put("/candidate/profile",json=body).status_code==200
    gen=app.dependency_overrides[get_db]();db=next(gen)
    profile=db.query(CandidateProfile).one();stored=json.loads(profile.data_json);stored.pop("languages")
    profile.data_json=json.dumps(stored)
    revision=db.query(ProfileRevision).one();receipt=json.loads(revision.payload_json);receipt.pop("languages")
    revision.payload_json=json.dumps(receipt);db.commit();gen.close()
    current=a.get("/candidate/profile").json()
    assert current["languages"]==[] and current["projects"]==stored["projects"] and current["certificates"]==stored["certificates"]
    body.pop("languages")
    replayed=a.put("/candidate/profile",json=body)
    assert replayed.status_code==200,replayed.text
    assert replayed.json()==current


def test_concurrent_first_profile_saves_do_not_overwrite_each_other(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base,get_db
    from app.models import User,CandidateProfile,ProfileRevision
    from app.security import hash_password
    from app.main import _buckets
    engine=create_engine(f"sqlite:///{(tmp_path/'profiles.db').as_posix()}",connect_args={"check_same_thread":False})
    Base.metadata.create_all(engine);factory=sessionmaker(engine)
    def override():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=override;_buckets.clear()
    try:
        with factory() as db:
            db.add(User(name="Parallel Candidate",email="parallel-profile@example.com",role="candidate",password_hash=hash_password("Concurrent-Profile-Password!7")));db.commit()
        with TestClient(app,headers={"X-CVDoJo-Request":"1"}) as first,TestClient(app,headers={"X-CVDoJo-Request":"1"}) as second:
            for client in (first,second):
                assert client.post("/auth/login",json={"email":"parallel-profile@example.com","password":"Concurrent-Profile-Password!7"}).status_code==200
            barrier=Barrier(2)
            def save(pair):
                client,title=pair;barrier.wait(timeout=10)
                return client.put("/candidate/profile",json=payload(headline=title))
            with ThreadPoolExecutor(max_workers=2) as pool:
                results=list(pool.map(save,[(first,"Birinci Sekme"),(second,"İkinci Sekme")]))
            assert sorted(r.status_code for r in results)==[200,409]
            winner=next(r.json() for r in results if r.status_code==200)
            assert first.get("/candidate/profile").json()==winner
            with factory() as db:
                assert db.query(CandidateProfile).count()==1
                assert db.query(ProfileRevision).count()==1
    finally:
        app.dependency_overrides.clear();engine.dispose()
