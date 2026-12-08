"""Versioned candidate attendance and recruiter-only interview worksheets."""
import json
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Query
from pydantic import BaseModel,ConfigDict,Field,StrictInt,model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .database import get_db
from .models import Interview,InterviewReply,InterviewWorksheetRevision,User,Application
from .interviews import get_interview,pack,now,recruiter,candidate
from .notification_events import emit,recruiters
from .job_workflow import application_basis

router=APIRouter()

class ReplyBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    request_id:UUID
    expected_version:StrictInt=Field(ge=1,le=2147483647)
    expected_reply_id:StrictInt|None=Field(default=None,ge=1,le=2147483647)
    answer:str=Field(pattern="^(confirmed|reschedule_requested)$")
    reason:str=Field(default="",max_length=1000)
    preferred_slot:str=Field(default="",max_length=300)

    @model_validator(mode="after")
    def detail(self):
        if self.answer=="reschedule_requested" and len(self.reason)<10:raise ValueError("Başka saat talebi için en az 10 karakterlik açıklama gerekli.")
        if self.answer=="confirmed" and (self.reason or self.preferred_slot):raise ValueError("Katılım onayına saat talebi eklenemez.")
        return self

def fingerprint(body):return json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)

@router.post("/applications/{application_id}/interviews/{interview_id}/attendance")
def attendance(application_id:int,interview_id:int,body:ReplyBody,user=Depends(candidate),db:Session=Depends(get_db)):
    item=get_interview(db,user,application_id,interview_id);payload=fingerprint(body)
    previous=db.query(InterviewReply).filter(InterviewReply.request_id==str(body.request_id)).first()
    if previous:
        if previous.interview_id!=item.id or previous.candidate_user_id!=user["user_id"] or previous.payload_json!=payload:raise HTTPException(409,"Bu işlem anahtarı farklı bir yanıt için kullanılmış.")
        if item.version!=body.expected_version:raise HTTPException(409,"Görüşme güncellendi. Yeni koşulları inceleyip yeniden yanıtlayın.")
        return pack(item)
    # Use the same candidate -> application -> interview lock order as scheduling/withdrawal.
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    db.query(Application).filter(Application.id==application_id).update({Application.stage:Application.stage},synchronize_session=False)
    db.query(Interview).filter(Interview.id==item.id).update({Interview.updated_at:Interview.updated_at},synchronize_session=False)
    db.refresh(item)
    previous=db.query(InterviewReply).filter(InterviewReply.request_id==str(body.request_id)).first()
    if previous:
        if previous.interview_id!=item.id or previous.candidate_user_id!=user["user_id"] or previous.payload_json!=payload:raise HTTPException(409,"Bu işlem anahtarı farklı bir yanıt için kullanılmış.")
        if item.version!=body.expected_version:raise HTTPException(409,"Görüşme güncellendi. Yeni koşulları inceleyip yeniden yanıtlayın.")
        return pack(item)
    if item.version!=body.expected_version or item.status!="scheduled" or item.starts_at<=now():raise HTTPException(409,"Görüşme değişmiş, iptal edilmiş veya başlamış. Güncel bilgileri yükleyin.")
    app=db.get(Application,application_id);db.refresh(app)
    if app.stage in {"elendi","geri_cekildi"}:raise HTTPException(409,"Sonuçlanmış başvuru için katılım yanıtı değiştirilemez.")
    latest=db.query(InterviewReply).filter(InterviewReply.interview_id==item.id,InterviewReply.schedule_version==item.version).order_by(InterviewReply.id.desc()).first()
    if (latest.id if latest else None)!=body.expected_reply_id:raise HTTPException(409,"Katılım yanıtı başka bir sekmede değişmiş. Görüşmeleri yenileyin.")
    row=InterviewReply(interview_id=item.id,schedule_version=item.version,candidate_user_id=user["user_id"],answer=body.answer,reason=body.reason,preferred_slot=body.preferred_slot,request_id=str(body.request_id),payload_json=payload)
    db.add(row);db.flush()
    emit(db,application_id,f"interview-attendance:{row.id}","interview","Aday katılımını onayladı" if body.answer=="confirmed" else "Aday başka saat talep etti",f"Başvuru #{application_id} için görüşme katılım yanıtını inceleyin.",recruiters(db),user["user_id"])
    try:db.commit()
    except IntegrityError:db.rollback();raise HTTPException(409,"Yanıt eş zamanlı kaydedildi. Görüşmeleri yenileyin.")
    db.refresh(item);db.expire(item,["replies"]);return pack(item)

class QuestionBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    id:UUID
    prompt:str=Field(min_length=3,max_length=1000)
    note:str=Field(default="",max_length=3000)

class WorksheetBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    request_id:UUID
    expected_version:StrictInt=Field(ge=0,le=2147483646)
    questions:list[QuestionBody]=Field(default_factory=list,max_length=20)
    notes:str=Field(default="",max_length=6000)

    @model_validator(mode="after")
    def distinct(self):
        if len({q.id for q in self.questions})!=len(self.questions):raise ValueError("Soru kimlikleri benzersiz olmalı.")
        return self

def worksheet(row):
    return {"version":row.version,"questions":json.loads(row.questions_json),"notes":row.notes,"author_name":row.author_name,"updated_at":row.created_at.isoformat()+"Z"} if row else {"version":0,"questions":[],"notes":"","author_name":None,"updated_at":None}

def latest_worksheet(db,iid):return db.query(InterviewWorksheetRevision).filter(InterviewWorksheetRevision.interview_id==iid).order_by(InterviewWorksheetRevision.version.desc()).first()

@router.get("/applications/{application_id}/interviews/{interview_id}/worksheet")
def get_worksheet(application_id:int,interview_id:int,user=Depends(recruiter),db:Session=Depends(get_db)):
    item=get_interview(db,user,application_id,interview_id);app=item.application;basis=application_basis(app)
    matched=json.loads(app.matched_json or "[]");missing=json.loads(app.missing_json or "[]")
    suggestions=[f"CV’nizde {skill} için görünen deneyiminizi somut bir proje üzerinden anlatır mısınız?" for skill in matched[:3]]
    suggestions += [f"Pozisyonun {skill} gereksinimini hangi çalışma veya örnekle gösterebilirsiniz?" for skill in missing[:2]]
    suggestions += ["Bir projenizde üstlendiğiniz rolü, verdiğiniz bir kararı ve elde ettiğiniz sonucu anlatır mısınız?"]
    return {"interview":pack(item),"candidate":{"name":app.full_name,"job_title":basis["title"],"summary":app.summary,"matched_skills":matched,"missing_skills":missing,"cv_sections":json.loads(app.sections_json or "{}")},"worksheet":worksheet(latest_worksheet(db,item.id)),"suggestions":suggestions}

@router.put("/applications/{application_id}/interviews/{interview_id}/worksheet")
def save_worksheet(application_id:int,interview_id:int,body:WorksheetBody,user=Depends(recruiter),db:Session=Depends(get_db)):
    item=get_interview(db,user,application_id,interview_id);payload=fingerprint(body)
    db.query(Interview).filter(Interview.id==item.id).update({Interview.updated_at:Interview.updated_at},synchronize_session=False)
    previous=db.query(InterviewWorksheetRevision).filter(InterviewWorksheetRevision.request_id==str(body.request_id)).first()
    if previous:
        if previous.interview_id!=item.id or previous.author_id!=user["user_id"] or previous.payload_json!=payload:raise HTTPException(409,"Bu işlem anahtarı farklı bir kayıt için kullanılmış.")
        return worksheet(previous)
    latest=latest_worksheet(db,item.id)
    if (latest.version if latest else 0)!=body.expected_version:raise HTTPException(409,"Görüşme notları başka bir sekmede değişmiş. Güncel kaydı yükleyin.")
    row=InterviewWorksheetRevision(interview_id=item.id,version=body.expected_version+1,questions_json=json.dumps([q.model_dump(mode="json") for q in body.questions],ensure_ascii=False),notes=body.notes,author_id=user["user_id"],author_name=user["name"],request_id=str(body.request_id),payload_json=payload)
    db.add(row)
    try:db.commit()
    except IntegrityError:db.rollback();raise HTTPException(409,"Notlar eş zamanlı kaydedildi. Güncel kaydı yükleyin.")
    db.refresh(row);return worksheet(row)

@router.get("/applications/{application_id}/interviews/{interview_id}/worksheet/history")
def worksheet_history(application_id:int,interview_id:int,before_id:int|None=Query(None,gt=0,le=2147483647),user=Depends(recruiter),db:Session=Depends(get_db)):
    get_interview(db,user,application_id,interview_id)
    query=db.query(InterviewWorksheetRevision).filter(InterviewWorksheetRevision.interview_id==interview_id)
    if before_id:query=query.filter(InterviewWorksheetRevision.id<before_id)
    rows=query.order_by(InterviewWorksheetRevision.id.desc()).limit(21).all()
    return {"items":[{"id":row.id,**worksheet(row)} for row in rows[:20]],"next_cursor":rows[19].id if len(rows)>20 else None}
