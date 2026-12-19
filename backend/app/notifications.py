"""Owner-bound inbox. Reading an alert never marks a conversation message read."""
from datetime import datetime,timezone
from typing import Literal
from fastapi import APIRouter,Depends,HTTPException,Query
from pydantic import BaseModel,ConfigDict,Field,StrictInt
from sqlalchemy import func
from sqlalchemy.orm import Session
from .database import get_db
from .models import Notification,Application
from .security import current_user

router=APIRouter()
NotificationKind=Literal["all","message","stage","interview","withdrawal","assessment"]
ANCHORS={"message":"mesajlar","stage":"basvuru-durumu","interview":"mulakatlar","withdrawal":"geri-cekme","assessment":"degerlendirme"}


class ReadAllBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    through_id: StrictInt=Field(ge=1,le=2147483647)


def visible(db,user):
    if user["role"] not in {"candidate","recruiter"}:raise HTTPException(403,"Bildirimlere erişilemiyor.")
    query=db.query(Notification).join(Application,Application.id==Notification.application_id).filter(Notification.user_id==user["user_id"],Notification.recipient_role==user["role"])
    if user["role"]=="candidate":query=query.filter(Application.candidate_user_id==user["user_id"])
    return query


def summary(db,user):
    query=visible(db,user)
    latest_id=query.with_entities(func.max(Notification.id)).scalar() or 0
    counts=dict(query.with_entities(Notification.kind,func.count(Notification.id)).filter(Notification.id<=latest_id,Notification.read_at.is_(None)).group_by(Notification.kind).all())
    return {"unread_count":sum(counts.values()),"latest_id":latest_id,"unread_by_kind":counts}


def pack(row,user):
    root="/aday/basvurular" if user["role"]=="candidate" else "/ik/aday"
    return {"id":row.id,"kind":row.kind,"title":row.title,"body":row.body,
            "created_at":row.created_at.isoformat()+"Z","read_at":row.read_at.isoformat()+"Z" if row.read_at else None,
            "href":f"{root}/{row.application_id}#{ANCHORS[row.kind]}"}


@router.get("/notifications/unread-count")
def unread_count(user=Depends(current_user),db:Session=Depends(get_db)):return summary(db,user)


@router.get("/notifications")
def inbox(view:Literal["all","unread"]="all",kind:NotificationKind="all",before_id:int|None=Query(None,gt=0,le=2147483647),limit:int=Query(20,ge=1,le=50),user=Depends(current_user),db:Session=Depends(get_db)):
    snapshot=summary(db,user)
    query=visible(db,user).filter(Notification.id<=snapshot["latest_id"])
    if view=="unread":query=query.filter(Notification.read_at.is_(None))
    if kind!="all":query=query.filter(Notification.kind==kind)
    if before_id is not None:query=query.filter(Notification.id<before_id)
    rows=query.order_by(Notification.id.desc()).limit(limit+1).all()
    return {"items":[pack(row,user) for row in rows[:limit]],"next_cursor":rows[limit-1].id if len(rows)>limit else None,"matching_unread_count":snapshot["unread_count"] if kind=="all" else snapshot["unread_by_kind"].get(kind,0),**snapshot}


@router.put("/notifications/{notification_id}/read")
def read_one(notification_id:int,user=Depends(current_user),db:Session=Depends(get_db)):
    row=visible(db,user).filter(Notification.id==notification_id).first() if 0<notification_id<=2147483647 else None
    if not row:raise HTTPException(404,"Bildirim bulunamadı.")
    timestamp=datetime.now(timezone.utc).replace(tzinfo=None)
    db.query(Notification).filter(Notification.id==row.id,Notification.user_id==user["user_id"],Notification.read_at.is_(None)).update({"read_at":timestamp},synchronize_session=False)
    db.commit();db.refresh(row)
    return {"id":row.id,"read_at":row.read_at.isoformat()+"Z",**summary(db,user)}


@router.post("/notifications/read")
def read_all(body:ReadAllBody,user=Depends(current_user),db:Session=Depends(get_db)):
    query=visible(db,user)
    if not query.filter(Notification.id==body.through_id).first():raise HTTPException(404,"Bildirim bulunamadı.")
    timestamp=datetime.now(timezone.utc).replace(tzinfo=None)
    ids=query.with_entities(Notification.id).filter(Notification.id<=body.through_id)
    db.query(Notification).filter(Notification.id.in_(ids),Notification.user_id==user["user_id"],Notification.read_at.is_(None)).update({"read_at":timestamp},synchronize_session=False)
    db.commit()
    return {"through_id":body.through_id,"read_at":timestamp.isoformat()+"Z",**summary(db,user)}
