"""Terminal candidate withdrawal with atomic cancellation and preserved history."""
import json
from datetime import datetime,timezone
from typing import Literal
from uuid import UUID,uuid5

from fastapi import APIRouter,Depends,HTTPException
from pydantic import BaseModel,ConfigDict,Field,field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .notification_events import application_withdrawn
from .database import get_db
from .models import Application,ApplicationWithdrawal,Assessment,Interview,InterviewRevision,User
from .security import current_user
from .process_history import record_transition
from .interviews import state as interview_state

router=APIRouter()
ACTIVE_STAGES={"basvuru","on_eleme","sinav","mulakat","teklif"}


class WithdrawalBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    request_id: UUID
    expected_stage: Literal["basvuru","on_eleme","sinav","mulakat","teklif"]
    reason: str=Field(min_length=10,max_length=2000)

    @field_validator("reason")
    @classmethod
    def safe_reason(cls,value):
        if any(ord(c)<32 and c not in "\r\n\t" or ord(c)==127 for c in value):raise ValueError("Geçersiz kontrol karakteri.")
        return value


def accessible(db,user,application_id):
    item=db.get(Application,application_id) if 0<application_id<=2147483647 else None
    if not item or (user["role"]!="recruiter" and item.candidate_user_id!=user["user_id"]):
        raise HTTPException(404,"Başvuru bulunamadı.")
    return item


def pack(record):
    if record is None:return None
    return {"application_id":record.application_id,"from_stage":record.from_stage,"stage":"geri_cekildi","reason":record.reason,
        "created_at":record.created_at.isoformat()+"Z","cancelled_interviews":record.cancelled_interviews,"cancelled_exams":record.cancelled_exams}


def repeated(db,user,application_id,body):
    record=db.query(ApplicationWithdrawal).filter(ApplicationWithdrawal.request_id==str(body.request_id)).first()
    if record and (record.application_id,record.author_id,record.from_stage,record.reason)!=(application_id,user["user_id"],body.expected_stage,body.reason):
        raise HTTPException(409,"Bu işlem anahtarı farklı bir geri çekme isteği için kullanılmış.")
    return record


def lock_active_application(db,application_id):
    count=db.query(Application).filter(Application.id==application_id,Application.stage!="geri_cekildi").update({Application.stage:Application.stage},synchronize_session=False)
    if count!=1:
        db.rollback();raise HTTPException(409,"Başvuru geri çekildiği için bu işlem yapılamaz.")


@router.get("/applications/{application_id}/withdrawal")
def withdrawal_info(application_id:int,user=Depends(current_user),db:Session=Depends(get_db)):
    accessible(db,user,application_id)
    return {"withdrawal":pack(db.query(ApplicationWithdrawal).filter(ApplicationWithdrawal.application_id==application_id).first())}


@router.post("/candidate/applications/{application_id}/withdraw")
def withdraw(application_id:int,body:WithdrawalBody,user=Depends(current_user),db:Session=Depends(get_db)):
    if user["role"]!="candidate":raise HTTPException(403,"Başvuruyu yalnızca sahibi olan aday geri çekebilir.")
    item=accessible(db,user,application_id)
    existing=repeated(db,user,application_id,body)
    if existing:return pack(existing)
    # Interviews lock the candidate before the application; use the same order.
    # Holding the candidate lock also blocks newly scheduled interview slots.
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    db.query(Application).filter(Application.id==application_id).update({Application.stage:Application.stage},synchronize_session=False)
    existing=repeated(db,user,application_id,body)
    if existing:return pack(existing)
    db.refresh(item)
    if item.stage not in ACTIVE_STAGES:raise HTTPException(409,"Sonuçlanmış veya geri çekilmiş başvuru geri çekilemez. Başvuru durumunu yenileyin.")
    if item.stage!=body.expected_stage:raise HTTPException(409,"Başvurunun aşaması değişmiş. Güncel başvuruyu yükleyip tekrar inceleyin.")
    with db.no_autoflush:
        record_transition(db,item,"geri_cekildi",body.reason,user,body.expected_stage,body.request_id)
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None)
        interviews=db.query(Interview).filter(Interview.application_id==application_id,Interview.status=="scheduled",Interview.ends_at>timestamp).all()
        for interview in interviews:
            before=interview_state(interview)
            interview.status="cancelled";interview.version+=1;interview.updated_at=timestamp
            db.add(InterviewRevision(interview_id=interview.id,author_id=user["user_id"],author_name=user["name"],action="cancelled",
                reason="Başvuru aday tarafından geri çekildi. Gerekçe: "+body.reason,before_json=json.dumps(before,ensure_ascii=False),
                after_json=json.dumps(interview_state(interview),ensure_ascii=False),request_id=str(uuid5(body.request_id,f"interview:{interview.id}")),
                payload_json=json.dumps({"source":"application_withdrawal","request_id":str(body.request_id)})))
        cancelled_exams=db.query(Assessment).filter(Assessment.application_id==application_id,Assessment.status.in_(["ready","started"])).update({"status":"cancelled"},synchronize_session=False)
        record=ApplicationWithdrawal(application_id=application_id,author_id=user["user_id"],from_stage=body.expected_stage,reason=body.reason,
            request_id=str(body.request_id),cancelled_interviews=len(interviews),cancelled_exams=cancelled_exams)
        db.add(record)
        application_withdrawn(db,item,body.request_id,user["user_id"])
    try:db.commit()
    except IntegrityError:
        db.rollback();existing=repeated(db,user,application_id,body)
        if existing:return pack(existing)
        raise HTTPException(409,"Başvuru başka bir işlemle değişti. Güncel durumu yükleyin.")
    db.refresh(record)
    return pack(record)
