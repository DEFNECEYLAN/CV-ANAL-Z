from datetime import date,timedelta
import re
from sqlalchemy import create_engine,text,inspect
from app.database import Base
from app.feature_migrations import migrate_feature_fields
from test_security import clients


def test_candidate_details_prefill_persist_and_keep_session_and_other_accounts(clients):
    hr,a,b=clients
    before=a.get('/account').json()
    assert before['first_name']=='alice' and before['last_name']==''
    assert before['birth_date'] is None and before['phone']==''
    data={'first_name':'Defne','last_name':'Ceylan','birth_date':'2000-05-12','phone':'+90 (532) 123-45-67'}
    response=a.patch('/account',json=data)
    assert response.status_code==200,response.text
    assert response.json()['phone']=='+905321234567'
    assert a.get('/account').json()['birth_date']=='2000-05-12'
    assert a.get('/auth/me').json()['name']=='Defne Ceylan'
    assert not {'birth_date','phone'}.intersection(a.get('/auth/me').json())
    assert a.get('/candidate/profile').json()['candidate_name']=='Defne Ceylan'
    assert b.get('/account').json()['first_name']=='bob'
    assert b.get('/account').json()['birth_date'] is None
    assert hr.patch('/account',json=data).status_code==403
    assert a.patch('/account',json={**data,'user_id':2}).status_code==422
    assert a.patch('/account',json={'first_name':'Defne','last_name':'Ceylan'}).status_code==200
    assert a.get('/account').json()['birth_date']=='2000-05-12'
    assert a.get('/account').json()['phone']=='+905321234567'
    assert a.patch('/account',json={**data,'birth_date':None,'phone':''}).status_code==200
    assert a.get('/account').json()['birth_date'] is None
    assert a.get('/account').json()['phone']==''


def test_invalid_details_do_not_overwrite_the_account(clients):
    _,a,_=clients
    base={'first_name':'Defne','last_name':'Ceylan','birth_date':None,'phone':''}
    for invalid in [{'birth_date':str(date.today()+timedelta(days=2))},{'birth_date':'1800-01-01'},{'birth_date':'2020-02-30'}, {'phone':'123'},{'phone':'abc1234567'},{'first_name':'<script>'},{'last_name':'  '},{'first_name':'a'*60,'last_name':'b'*60}]:
        assert a.patch('/account',json={**base,**invalid}).status_code==422
    assert a.get('/auth/me').json()['name']=='alice'
    response=a.patch('/account',json={**base,'first_name':'  İpek   Deniz ','last_name':'D’Angelo'})
    assert response.status_code==200
    assert response.json()['name']=='İpek Deniz D’Angelo'


def test_nullable_account_migration_is_idempotent_and_keeps_legacy_values(tmp_path):
    engine=create_engine('sqlite:///'+str(tmp_path/'account.db'))
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        for column in ['first_name','last_name','birth_date','phone']:connection.execute(text('ALTER TABLE users DROP COLUMN '+column))
        connection.execute(text("INSERT INTO users (name,email,password_hash,role) VALUES ('Legacy Owner','legacy-account@example.com','not-a-real-credential','candidate')"))
    migrate_feature_fields(engine);migrate_feature_fields(engine)
    assert {'first_name','last_name','birth_date','phone'}<={x['name'] for x in inspect(engine).get_columns('users')}
    with engine.connect() as connection:
        row=connection.execute(text('SELECT name,first_name,last_name,birth_date,phone FROM users')).one()
        assert tuple(row)==('Legacy Owner',None,None,None,None)
    engine.dispose()


def test_minimum_eight_and_long_passwords_work_through_all_account_actions(clients,monkeypatch):
    from app import accounts
    _,a,_=clients
    long='Aa1!'+('x'*2048)
    response=a.post('/auth/register',json={'name':'Long Password Owner','email':'long-account@example.com','password':long})
    assert response.status_code==201
    assert a.post('/auth/login',json={'email':'long-account@example.com','password':long}).status_code==200
    assert a.post('/account/password',json={'current_password':long,'new_password':'Aa1!bcde'}).status_code==200
    assert a.get('/auth/me').status_code==401
    assert a.post('/auth/login',json={'email':'long-account@example.com','password':'Aa1!bcde'}).status_code==200
    for key,value in {'SMTP_HOST':'mail.example.com','SMTP_FROM':'accounts@example.com','PUBLIC_APP_URL':'http://127.0.0.1:3000'}.items():monkeypatch.setenv(key,value)
    outbox=[];monkeypatch.setattr(accounts,'send_mail',lambda address,subject,body:outbox.append(body))
    assert a.post('/auth/password/forgot',json={'email':'long-account@example.com'}).status_code==200
    token=re.search(r'#token=([\w-]+)',outbox[-1]).group(1)
    assert a.post('/auth/password/reset',json={'token':token,'new_password':long}).status_code==200
    assert a.post('/auth/login',json={'email':'long-account@example.com','password':long}).status_code==200
