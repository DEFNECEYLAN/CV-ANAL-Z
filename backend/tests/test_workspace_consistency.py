import pytest
from uuid import uuid4
from datetime import datetime
from app.names import person_name
from app.database import get_db
from app.main import app
from app.models import User,Application,Notification
from sqlalchemy import text
from test_security import clients,job
from test_interviews import submitted


@pytest.mark.parametrize("raw,expected",[("oğuz kağan kahraman","Oğuz Kağan Kahraman"),("  İPEK   IŞIK  ","İpek Işık"),("ışıl ipek","Işıl İpek"),("Görüşme İK Uzmanı","Görüşme İK Uzmanı"),("ayşe-nur o’neill","Ayşe-Nur O’Neill"),("i\u0307pek yılmaz","İpek Yılmaz")])
def test_turkish_person_name(raw,expected):
    assert person_name(raw)==expected
    assert person_name(expected)==expected


def test_names_are_stored_normalized_and_legacy_display_does_not_rewrite(clients):
    hr,a,b=clients
    saved=a.patch('/account',json={'first_name':'oğuz kağan','last_name':'kahraman'}).json()
    assert saved['name']=='Oğuz Kağan Kahraman'
    gen=app.dependency_overrides[get_db]();db=next(gen)
    user=db.query(User).filter_by(email='alice@example.com').one()
    assert user.first_name=='Oğuz Kağan' and user.last_name=='Kahraman'
    db.execute(text("UPDATE users SET name='ışıl ipek', first_name='ışıl', last_name='ipek' WHERE id=:id"),{'id':user.id});db.commit()
    assert a.get('/auth/me').json()['name']=='Işıl İpek'
    assert a.get('/account').json()['first_name']=='Işıl'
    assert db.execute(text('SELECT name FROM users WHERE id=:id'),{'id':user.id}).scalar()=='ışıl ipek'
    gen.close()


def test_public_and_recruiter_jobs_use_the_same_city_work_mode_and_version(clients):
    hr,a,b=clients;jid=job(hr);record=hr.get('/recruiter/jobs').json()[0]
    body={key:record[key] for key in ('title','department','level','description','skills')}
    response=hr.patch(f'/jobs/{jid}',json={**body,'location':'Ankara / Hibrit','work_mode':'remote','expected_version':record['version'],'status':'published','request_id':str(uuid4()),'reason':'Konum ve çalışma modeli aynı ilan kaynağından doğrulandı.'})
    assert response.status_code==200,response.text
    public=next(row for row in a.get('/jobs').json() if row['id']==jid)
    internal=next(row for row in hr.get('/recruiter/jobs').json() if row['id']==jid)
    for key in ('location','work_mode','version','title','department'):
        assert public[key]==internal[key]
    assert public['location']=='Ankara' and public['work_mode']=='remote'


def test_filtered_unread_counts_cover_pagination_and_exclude_read_rows(clients):
    hr,a,b=clients;aid=submitted(hr,a)
    gen=app.dependency_overrides[get_db]();db=next(gen);application=db.get(Application,aid)
    for i in range(25):
        db.add(Notification(user_id=application.candidate_user_id,recipient_role='candidate',application_id=aid,event_key=f'count-check-{i}',kind='message' if i<23 else 'stage',title='Süreç güncellemesi',body='Başvurunuzdaki yeni bilgiyi inceleyin.',read_at=datetime.utcnow() if i==0 else None))
    db.commit();gen.close()
    first=a.get('/notifications?kind=message&limit=5').json()
    assert len(first['items'])==5 and first['matching_unread_count']==22
    assert first['unread_count']==24 and first['unread_by_kind']=={'message':22,'stage':2}
    marked=a.put(f"/notifications/{first['items'][0]['id']}/read").json()
    assert marked['unread_count']==23 and marked['unread_by_kind']['message']==21
    assert b.get('/notifications').json()['unread_count']==0
    second=a.get(f"/notifications?kind=message&before_id={first['next_cursor']}&limit=5").json()
    assert second['matching_unread_count']==21
