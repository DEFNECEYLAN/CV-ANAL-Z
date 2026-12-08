"""Application-bound interviews, shared details and immutable change history."""
import json
from datetime import datetime, timezone, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator, HttpUrl
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from .notification_events import interview_changed
from .database import get_db
from .models import Application, Interview, InterviewRevision, User
from .security import current_user
from .job_workflow import application_basis

router = APIRouter()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ScheduleBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    request_id: UUID
    title: str = Field(min_length=3, max_length=120)
    starts_at: datetime
    duration_minutes: StrictInt = Field(ge=15, le=240)
    kind: Literal["online", "onsite", "phone"]
    purpose: Literal["technical","hr","project"] = "technical"
    location: str = Field(default="", max_length=500)
    meeting_url: str = Field(default="", max_length=1500)
    instructions: str = Field(default="", max_length=4000)

    @field_validator("starts_at")
    @classmethod
    def aware_date(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Saat dilimi içeren bir tarih gerekli.")
        return value.astimezone(timezone.utc)

    @field_validator("meeting_url")
    @classmethod
    def secure_url(cls, value):
        if value:
            parsed=HttpUrl(value)
            if parsed.scheme != "https" or parsed.username or parsed.password or any(c.isspace() for c in value):
                raise ValueError("Kimlik bilgisi içermeyen HTTPS bağlantısı kullanın.")
            return str(parsed)
        return value

    @model_validator(mode="after")
    def required_connection(self):
        if self.kind == "online" and (not self.meeting_url or self.location):
            raise ValueError("Çevrim içi görüşme için yalnızca katılım bağlantısını girin.")
        if self.kind != "online" and (not self.location or self.meeting_url):
            raise ValueError("Yüz yüze görüşmede adres, telefon görüşmesinde arama bilgisini girin.")
        return self


class RescheduleBody(ScheduleBody):
    expected_version: StrictInt = Field(ge=1, le=2147483647)
    reason: str = Field(min_length=10, max_length=2000)


class CancelBody(BaseModel):
    model_config=ConfigDict(extra="forbid", str_strip_whitespace=True)
    request_id: UUID
    expected_version: StrictInt = Field(ge=1, le=2147483647)
    reason: str = Field(min_length=10, max_length=2000)


def recruiter(user=Depends(current_user)):
    if user["role"] != "recruiter":
        raise HTTPException(403,"Görüşmeleri yalnızca İK ekibi yönetebilir.")
    return user


def candidate(user=Depends(current_user)):
    if user["role"] != "candidate":
        raise HTTPException(403,"Bu alan aday hesaplarına özeldir.")
    return user


def application(db, user, application_id):
    item=db.get(Application,application_id) if 0 < application_id <= 2147483647 else None
    if not item or (user["role"] != "recruiter" and item.candidate_user_id != user["user_id"]):
        raise HTTPException(404,"Başvuru bulunamadı.")
    return item


def state(item):
    return {"title":item.title,"starts_at":item.starts_at.isoformat()+"Z","ends_at":item.ends_at.isoformat()+"Z",
            "kind":item.kind,"purpose":item.purpose,"location":item.location,"meeting_url":item.meeting_url,"instructions":item.instructions,
            "status":item.status,"version":item.version}


def pack(item):
    reply=next((row for row in reversed(item.replies) if row.schedule_version==item.version),None)
    return {**state(item),"id":item.id,"application_id":item.application_id,
            "attendance_open":item.status=="scheduled" and item.starts_at>now() and item.application.stage not in {"elendi","geri_cekildi"},
            "attendance":{"id":reply.id,"answer":reply.answer,"reason":reply.reason,"preferred_slot":reply.preferred_slot,"schedule_version":reply.schedule_version,"created_at":reply.created_at.isoformat()+"Z"} if reply else None,
            "job_title":application_basis(item.application)["title"],"candidate_name":item.application.full_name,
            "organizer_name":item.organizer_name,"updated_at":item.updated_at.isoformat()+"Z"}


def get_interview(db, user, application_id, interview_id):
    item=db.get(Interview,interview_id) if 0 < interview_id <= 2147483647 else None
    if not item or item.application_id != application_id:
        raise HTTPException(404,"Görüşme bulunamadı.")
    application(db,user,application_id)
    return item


def repeated(db, user, app_id, interview_id, action, body):
    row=db.query(InterviewRevision).filter(InterviewRevision.request_id==str(body.request_id)).first()
    if not row:return None
    item=db.get(Interview,row.interview_id)
    fingerprint=json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)
    if (row.author_id != user["user_id"] or item.application_id != app_id or
        (interview_id is not None and row.interview_id != interview_id) or row.action != action or row.payload_json != fingerprint):
        raise HTTPException(409,"Bu işlem anahtarı farklı bir değişiklik için kullanılmış.")
    db.refresh(item)
    return item


def mutate(db,user,app_id,body,interview_id=None,cancel=False):
    app=application(db,user,app_id)
    item=get_interview(db,user,app_id,interview_id) if interview_id is not None else None
    action="cancelled" if cancel else "updated" if item else "scheduled"
    previous=repeated(db,user,app_id,interview_id,action,body)
    if previous:return pack(previous)
    if app.candidate_user_id is None:
        raise HTTPException(409,"Aday hesabına bağlı olmayan başvuruya görüşme planlanamaz.")
    organizer_id=item.organizer_id if item else user["user_id"]
    # Stable user-row locks serialize competing candidate/organizer reservations,
    # including bookings made through different applications and recruiters.
    for user_id in sorted({app.candidate_user_id,organizer_id}):
        db.query(User).filter(User.id==user_id).update({User.name:User.name},synchronize_session=False)
    db.query(Application).filter(Application.id==app_id).update({Application.stage:Application.stage},synchronize_session=False)
    previous=repeated(db,user,app_id,interview_id,action,body)
    if previous:return pack(previous)
    if item:
        db.refresh(item)
        if item.version != body.expected_version or item.status != "scheduled":
            raise HTTPException(409,"Görüşme değişmiş veya iptal edilmiş. Kayıtları yenileyin.")
        if item.ends_at <= now():
            raise HTTPException(409,"Sona eren görüşme değiştirilemez.")
    before=state(item) if item else {}
    if cancel:
        values={"status":"cancelled"}
    else:
        db.refresh(app)
        if app.stage=="geri_cekildi":raise HTTPException(409,"Geri çekilen başvuruya görüşme planlanamaz.")
        if app.stage=="elendi":raise HTTPException(409,"Elendi aşamasındaki başvuruya görüşme planlanamaz.")
        start=body.starts_at.replace(tzinfo=None)
        if not now() < start <= now()+timedelta(days=365):
            raise HTTPException(422,"Görüşme gelecek 365 gün içinde başlamalı.")
        end=start+timedelta(minutes=body.duration_minutes)
        conflicts=db.query(Interview).join(Application,Interview.application_id==Application.id).filter(
            Interview.status=="scheduled",Interview.starts_at<end,Interview.ends_at>start,
            or_(Application.candidate_user_id==app.candidate_user_id,Interview.organizer_id==organizer_id))
        if item:conflicts=conflicts.filter(Interview.id!=item.id)
        if conflicts.first():raise HTTPException(409,"Adayın veya görüşmeyi düzenleyen İK kullanıcısının bu saatlerde başka bir görüşmesi var.")
        values={"title":body.title,"starts_at":start,"ends_at":end,"kind":body.kind,"location":body.location,
                "meeting_url":body.meeting_url,"instructions":body.instructions,"status":"scheduled",
                "purpose":item.purpose if item and "purpose" not in body.model_fields_set else body.purpose}
    if item:
        count=db.query(Interview).filter(Interview.id==item.id,Interview.version==body.expected_version,Interview.status=="scheduled").update(
            {**values,"version":body.expected_version+1,"updated_at":now()},synchronize_session=False)
        if count != 1:
            db.rollback();raise HTTPException(409,"Görüşme başka bir işlemle değişti. Kayıtları yenileyin.")
        db.refresh(item)
    else:
        author=db.get(User,user["user_id"])
        item=Interview(application_id=app.id,organizer_id=organizer_id,organizer_name=author.name,**values)
        db.add(item);db.flush()
    author=db.get(User,user["user_id"])
    db.add(InterviewRevision(interview_id=item.id,author_id=author.id,author_name=author.name,action=action,
        reason=body.reason if hasattr(body,"reason") else "Görüşme planlandı.",before_json=json.dumps(before,ensure_ascii=False),
        after_json=json.dumps(state(item),ensure_ascii=False),request_id=str(body.request_id),
        payload_json=json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)))
    try:
        interview_changed(db,app,item,action,body.request_id,user["user_id"])
        db.commit()
    except IntegrityError:
        db.rollback()
        previous=repeated(db,user,app_id,interview_id,action,body)
        if previous:return pack(previous)
        raise HTTPException(409,"Görüşme başka bir işlemle değişti. Kayıtları yenileyin.")
    db.refresh(item)
    return pack(item)


@router.get("/applications/{application_id}/interviews")
def interviews(application_id:int,before_id:int|None=Query(None,gt=0,le=2147483647),limit:int=Query(20,ge=1,le=50),user=Depends(current_user),db:Session=Depends(get_db)):
    application(db,user,application_id)
    query=db.query(Interview).options(joinedload(Interview.application),selectinload(Interview.replies)).filter(Interview.application_id==application_id)
    if before_id is not None:query=query.filter(Interview.id<before_id)
    rows=query.order_by(Interview.id.desc()).limit(limit+1).all()
    return {"items":[pack(row) for row in rows[:limit]],"next_cursor":rows[limit-1].id if len(rows)>limit else None}


@router.post("/applications/{application_id}/interviews")
def schedule(application_id:int,body:ScheduleBody,user=Depends(recruiter),db:Session=Depends(get_db)):
    return mutate(db,user,application_id,body)


@router.patch("/applications/{application_id}/interviews/{interview_id}")
def update(application_id:int,interview_id:int,body:RescheduleBody,user=Depends(recruiter),db:Session=Depends(get_db)):
    return mutate(db,user,application_id,body,interview_id)


@router.post("/applications/{application_id}/interviews/{interview_id}/cancel")
def cancel(application_id:int,interview_id:int,body:CancelBody,user=Depends(recruiter),db:Session=Depends(get_db)):
    return mutate(db,user,application_id,body,interview_id,cancel=True)


@router.get("/applications/{application_id}/interviews/{interview_id}/history")
def history(application_id:int,interview_id:int,before_id:int|None=Query(None,gt=0,le=2147483647),limit:int=Query(20,ge=1,le=50),user=Depends(current_user),db:Session=Depends(get_db)):
    get_interview(db,user,application_id,interview_id)
    query=db.query(InterviewRevision).filter(InterviewRevision.interview_id==interview_id)
    if before_id is not None:query=query.filter(InterviewRevision.id<before_id)
    rows=query.order_by(InterviewRevision.id.desc()).limit(limit+1).all()
    return {"items":[{"id":row.id,"action":row.action,"author_name":row.author_name,"reason":row.reason,
        "created_at":row.created_at.isoformat()+"Z","before":json.loads(row.before_json),"after":json.loads(row.after_json)} for row in rows[:limit]],
        "next_cursor":rows[limit-1].id if len(rows)>limit else None}


@router.get("/candidate/interviews")
def agenda(view:Literal["upcoming","past","cancelled"]="upcoming",offset:int=Query(0,ge=0,le=10000),limit:int=Query(20,ge=1,le=50),user=Depends(candidate),db:Session=Depends(get_db)):
    query=db.query(Interview).join(Application,Interview.application_id==Application.id).options(joinedload(Interview.application),selectinload(Interview.replies)).filter(Application.candidate_user_id==user["user_id"])
    if view=="cancelled":query=query.filter(Interview.status=="cancelled").order_by(Interview.updated_at.desc(),Interview.id.desc())
    elif view=="past":query=query.filter(Interview.status=="scheduled",Interview.ends_at<=now()).order_by(Interview.starts_at.desc(),Interview.id.desc())
    else:query=query.filter(Interview.status=="scheduled",Interview.ends_at>now()).order_by(Interview.starts_at,Interview.id)
    rows=query.offset(offset).limit(limit+1).all()
    return {"items":[pack(row) for row in rows[:limit]],"next_offset":offset+limit if len(rows)>limit else None}
