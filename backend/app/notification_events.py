"""Create minimal in-app notifications in the source event's transaction."""
from .models import User,Notification

STAGE_LABELS={"basvuru":"Başvuru alındı","on_eleme":"Ön değerlendirme","sinav":"Mesleki değerlendirme","mulakat":"Görüşme","teklif":"Teklif","elendi":"Olumsuz sonuçlandı"}


def emit(db,application_id,event_key,kind,title,body,recipient_ids,actor_id=None):
    recipients=set(recipient_ids)-{actor_id,None}
    if not recipients:return
    # Source mutations are already serialized by application/candidate locks.
    # The database constraint is the final guard against repeated delivery.
    existing={row.user_id for row in db.query(Notification.user_id).filter(Notification.event_key==event_key,Notification.user_id.in_(recipients)).all()}
    users=db.query(User).filter(User.id.in_(recipients-existing),User.role.in_(["candidate","recruiter"])).all()
    for user in users:db.add(Notification(user_id=user.id,recipient_role=user.role,application_id=application_id,event_key=event_key,kind=kind,title=title,body=body))


def recruiters(db):return [row.id for row in db.query(User.id).filter(User.role=="recruiter").all()]


def candidate_owner(db,application):
    return [row.id for row in db.query(User.id).filter(User.id==application.candidate_user_id,User.role=="candidate").all()]


def message_created(db,application,message):
    recipients=recruiters(db) if message.sender_role=="candidate" else candidate_owner(db,application)
    side="Adaydan" if message.sender_role=="candidate" else "İK ekibinden"
    emit(db,application.id,f"message:{message.id}","message","Yeni mesaj",f"{side} başvuru #{application.id} için yeni bir mesaj aldınız.",recipients,message.sender_id)


def stage_changed(db,application,stage,request_id,actor_id):
    if stage=="geri_cekildi":return  # Withdrawal has a single, separate HR alert.
    label=STAGE_LABELS.get(stage,"Güncel durum")
    emit(db,application.id,f"stage:{request_id}","stage","Başvuru aşaması güncellendi",f"Başvuru #{application.id}: {label}. Güncel durumu başvuru ayrıntısından inceleyebilirsiniz.",candidate_owner(db,application),actor_id)


def interview_changed(db,application,interview,action,request_id,actor_id):
    title={"scheduled":"Görüşme planlandı","updated":"Görüşme güncellendi","cancelled":"Görüşme iptal edildi"}[action]
    organizers=[row.id for row in db.query(User.id).filter(User.id==interview.organizer_id,User.role=="recruiter").all()]
    emit(db,application.id,f"interview:{request_id}","interview",title,f"Başvuru #{application.id} için görüşme bilgilerini ve katılım koşullarını inceleyin.",[*candidate_owner(db,application),*organizers],actor_id)


def application_withdrawn(db,application,request_id,actor_id):
    emit(db,application.id,f"withdrawal:{request_id}","withdrawal","Başvuru geri çekildi",f"Başvuru #{application.id} aday tarafından geri çekildi. Gerekçe ve iptal bilgileri başvuru ayrıntısındadır.",recruiters(db),actor_id)


def assessment_submitted(db,exam,actor_id):
    if exam.application_id is not None:
        emit(db,exam.application_id,f"assessment:{exam.id}:submitted","assessment","Başvuru değerlendirmesi tamamlandı",f"Başvuru #{exam.application_id} için sınav teslim edildi. Sonuçları inceleyebilirsiniz.",recruiters(db),actor_id)
