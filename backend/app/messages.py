"""Private application conversations. No external delivery or HTML rendering."""
from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .notification_events import message_created
from .database import get_db
from .models import Application, ApplicationMessage, MessageRead, User
from .security import current_user

router = APIRouter()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class MessageBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    request_id: UUID
    body: str = Field(min_length=1,max_length=4000)

    @field_validator("body",mode="before")
    @classmethod
    def plain_text(cls,value):
        if isinstance(value,str):
            value=value.replace("\r\n","\n").replace("\r","\n").strip()
            if any(ord(char)<32 and char not in "\n\t" or ord(char)==127 for char in value):
                raise ValueError("Mesaj geçersiz kontrol karakterleri içeriyor.")
        return value


class ReadBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    message_ids: list[Annotated[StrictInt,Field(ge=1,le=2147483647)]] = Field(min_length=1,max_length=50)


def access(db,user,application_id):
    item=db.get(Application,application_id) if 0 < application_id <= 2147483647 else None
    if not item or user["role"] not in {"candidate","recruiter"} or (user["role"]=="candidate" and item.candidate_user_id!=user["user_id"]):
        raise HTTPException(404,"Başvuru bulunamadı.")
    return item


def pack(db,user,application,rows):
    ids=[row.id for row in rows]
    receipts=db.query(MessageRead.message_id,MessageRead.reader_id,User.role).join(User,User.id==MessageRead.reader_id).filter(MessageRead.message_id.in_(ids)).all() if ids else []
    mine={message_id for message_id,reader_id,role in receipts if reader_id==user["user_id"]}
    candidate_read={message_id for message_id,reader_id,role in receipts if reader_id==application.candidate_user_id}
    recruiter_read={message_id for message_id,reader_id,role in receipts if role=="recruiter"}
    return [{"id":row.id,"body":row.body,"sender_name":row.sender_name,"sender_role":row.sender_role,
             "is_own":row.sender_id==user["user_id"],"read_by_me":row.sender_role==user["role"] or row.id in mine,
             "read_by_recipient":row.id in (recruiter_read if row.sender_role=="candidate" else candidate_read),
             "created_at":row.created_at.isoformat()+"Z"} for row in rows]


def replay(db,user,application_id,body):
    row=db.query(ApplicationMessage).filter(ApplicationMessage.sender_id==user["user_id"],ApplicationMessage.request_id==str(body.request_id)).first()
    if row and (row.application_id!=application_id or row.body!=body.body):
        raise HTTPException(409,"Bu işlem anahtarı farklı bir mesaj için kullanılmış.")
    return row


@router.get("/applications/{application_id}/messages")
def messages(application_id:int,before_id:int|None=Query(None,gt=0,le=2147483647),after_id:int|None=Query(None,ge=0,le=2147483647),limit:int=Query(30,ge=1,le=50),tracked_ids:list[Annotated[int,Field(ge=1,le=2147483647)]]=Query(default=[],max_length=50),user=Depends(current_user),db:Session=Depends(get_db)):
    item=access(db,user,application_id)
    if before_id is not None and after_id is not None:
        raise HTTPException(422,"Tek bir sayfalama yönü seçin.")
    query=db.query(ApplicationMessage).filter(ApplicationMessage.application_id==application_id)
    if before_id is not None:query=query.filter(ApplicationMessage.id<before_id)
    if after_id is not None:query=query.filter(ApplicationMessage.id>after_id)
    rows=query.order_by(ApplicationMessage.id.asc() if after_id is not None else ApplicationMessage.id.desc()).limit(limit+1).all()
    more=len(rows)>limit;rows=rows[:limit]
    if after_id is None:rows.reverse()
    tracked=db.query(ApplicationMessage).filter(ApplicationMessage.application_id==application_id,ApplicationMessage.id.in_(tracked_ids)).all() if tracked_ids else []
    if len(tracked)!=len(set(tracked_ids)):raise HTTPException(404,"Mesaj bulunamadı.")
    receipts=[{key:entry[key] for key in ("id","read_by_recipient","read_by_me")} for entry in pack(db,user,item,tracked)]
    return {"items":pack(db,user,item,rows),"receipts":receipts,"can_send":item.candidate_user_id is not None,
            "older_cursor":rows[0].id if more and after_id is None else None,
            "newer_cursor":rows[-1].id if more and after_id is not None else None}


@router.post("/applications/{application_id}/messages")
def send(application_id:int,body:MessageBody,user=Depends(current_user),db:Session=Depends(get_db)):
    item=access(db,user,application_id)
    previous=replay(db,user,application_id,body)
    if previous:return pack(db,user,item,[previous])[0]
    if item.candidate_user_id is None:
        raise HTTPException(409,"Bu başvuru bir aday hesabına bağlı olmadığı için mesaj gönderilemiyor.")
    # Serialize per-sender quotas and per-conversation inserts across workers.
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    db.query(Application).filter(Application.id==application_id).update({Application.stage:Application.stage},synchronize_session=False)
    previous=replay(db,user,application_id,body)
    if previous:return pack(db,user,item,[previous])[0]
    count=db.query(func.count(ApplicationMessage.id)).filter(ApplicationMessage.sender_id==user["user_id"],ApplicationMessage.created_at>=now()-timedelta(minutes=1)).scalar()
    if count>=20:
        raise HTTPException(429,"Bir dakika içinde en fazla 20 mesaj gönderebilirsiniz. Biraz bekleyip tekrar deneyin.",headers={"Retry-After":"60"})
    row=ApplicationMessage(application_id=application_id,sender_id=user["user_id"],sender_name=user["name"],sender_role=user["role"],body=body.body,request_id=str(body.request_id))
    db.add(row)
    try:
        db.flush()
        message_created(db,item,row)
        db.commit()
    except IntegrityError:
        db.rollback();row=replay(db,user,application_id,body)
        if row is None:raise HTTPException(409,"Mesaj eşzamanlı başka bir işlemle değişti. Yeniden deneyin.")
    db.refresh(row)
    return pack(db,user,item,[row])[0]


@router.post("/applications/{application_id}/messages/read")
def mark_read(application_id:int,body:ReadBody,user=Depends(current_user),db:Session=Depends(get_db)):
    access(db,user,application_id)
    db.query(Application).filter(Application.id==application_id).update({Application.stage:Application.stage},synchronize_session=False)
    ids=set(body.message_ids)
    rows=db.query(ApplicationMessage).filter(ApplicationMessage.application_id==application_id,ApplicationMessage.id.in_(ids)).all()
    if len(rows)!=len(ids):raise HTTPException(404,"Mesaj bulunamadı.")
    # A receipt is recorded only for explicit, rendered incoming message IDs.
    incoming={row.id for row in rows if row.sender_role!=user["role"]}
    existing={row.message_id for row in db.query(MessageRead).filter(MessageRead.reader_id==user["user_id"],MessageRead.message_id.in_(incoming)).all()} if incoming else set()
    for message_id in incoming-existing:db.add(MessageRead(message_id=message_id,reader_id=user["user_id"]))
    db.commit()
    return {"read_ids":sorted(incoming)}
