"""Candidate-owned job bookmarks; unpublished edits never enter the saved view."""
import json
from datetime import datetime,timezone,timedelta
from typing import Literal

from fastapi import APIRouter,Depends,HTTPException,Query
from sqlalchemy import func,or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session,joinedload

from .database import get_db
from .models import SavedJob,Job,Application,User
from .security import current_user
from .job_workflow import get_job,require_open,lock_open_job,job_state

router=APIRouter()
MAX_ITEMS=100


def candidate(user=Depends(current_user)):
    if user["role"]!="candidate":raise HTTPException(403,"Bu alan aday hesaplarına özeldir.")
    return user


def pack_items(db,user,rows):
    job_ids=[row.job_id for row in rows]
    latest=db.query(Application.job_id,func.max(Application.id).label("application_id")).filter(
        Application.candidate_user_id==user["user_id"],Application.job_id.in_(job_ids)).group_by(Application.job_id).subquery()
    applications=db.query(Application.id,Application.job_id,Application.stage,Application.created_at).join(latest,Application.id==latest.c.application_id).all() if rows else []
    by_job={item.job_id:{"id":item.id,"stage":item.stage,"created_at":item.created_at.isoformat()+"Z"} for item in applications}
    result=[]
    for row in rows:
        saved=json.loads(row.snapshot_json)
        expired=bool(row.job and row.job.application_deadline and row.job.application_deadline<datetime.now(timezone(timedelta(hours=3))).date())
        published=row.job is not None and row.job.status=="published" and not expired
        data=job_state(row.job) if published else saved
        # Closed/draft jobs retain only what this candidate previously saved.
        # A later draft description or title may contain private recruiter work.
        public={key:data[key] for key in ("id","title","department","level","location","description","skills","version")}
        availability="published" if published else "closed" if row.job and (row.job.status=="closed" or expired) else "unavailable"
        result.append({"id":row.id,"job_id":row.job_id,"saved_at":row.created_at.isoformat()+"Z",
            "saved_version":saved["version"],"job":public,"availability":availability,
            "updated_since_saved":published and row.job.version!=saved["version"],"application":by_job.get(row.job_id)})
    return result


@router.get("/candidate/saved-jobs/ids")
def saved_ids(user=Depends(candidate),db:Session=Depends(get_db)):
    ids=[row.job_id for row in db.query(SavedJob.job_id).filter(SavedJob.candidate_user_id==user["user_id"]).order_by(SavedJob.id.desc()).all()]
    return {"job_ids":ids,"total_count":len(ids),"max_items":MAX_ITEMS}


@router.get("/candidate/saved-jobs")
def list_saved(view:Literal["all","not_applied","applied","unavailable"]="all",before_id:int|None=Query(None,gt=0,le=2147483647),limit:int=Query(20,ge=1,le=50),user=Depends(candidate),db:Session=Depends(get_db)):
    query=db.query(SavedJob).outerjoin(Job,SavedJob.job_id==Job.id).options(joinedload(SavedJob.job)).filter(SavedJob.candidate_user_id==user["user_id"])
    applied=db.query(Application.id).filter(Application.job_id==SavedJob.job_id,Application.candidate_user_id==user["user_id"]).exists()
    if view=="applied":query=query.filter(applied)
    elif view=="not_applied":query=query.filter(~applied)
    elif view=="unavailable":query=query.filter(or_(Job.id.is_(None),Job.status!="published",Job.application_deadline<datetime.now(timezone(timedelta(hours=3))).date()))
    if before_id is not None:query=query.filter(SavedJob.id<before_id)
    rows=query.order_by(SavedJob.id.desc()).limit(limit+1).all()
    total=db.query(func.count(SavedJob.id)).filter(SavedJob.candidate_user_id==user["user_id"]).scalar()
    return {"items":pack_items(db,user,rows[:limit]),"next_cursor":rows[limit-1].id if len(rows)>limit else None,
            "total_count":total,"max_items":MAX_ITEMS}


@router.put("/candidate/saved-jobs/{job_id}")
def save_job(job_id:int,user=Depends(candidate),db:Session=Depends(get_db)):
    if not 0<job_id<=2147483647:raise HTTPException(404,"İlan bulunamadı.")
    # Per-candidate serialization protects the quota and concurrent duplicate saves.
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    existing=db.query(SavedJob).filter(SavedJob.candidate_user_id==user["user_id"],SavedJob.job_id==job_id).first()
    if existing:return pack_items(db,user,[existing])[0]
    job=get_job(db,job_id);require_open(job)
    count=db.query(func.count(SavedJob.id)).filter(SavedJob.candidate_user_id==user["user_id"]).scalar()
    if count>=MAX_ITEMS:raise HTTPException(409,f"Takip listenizde en fazla {MAX_ITEMS} ilan bulunabilir. Önce bir ilanı kaldırın.")
    lock_open_job(db,job.id,job.version);db.refresh(job)
    row=SavedJob(candidate_user_id=user["user_id"],job_id=job.id,snapshot_json=json.dumps(job_state(job),ensure_ascii=False))
    db.add(row)
    try:db.commit()
    except IntegrityError:
        db.rollback();row=db.query(SavedJob).filter(SavedJob.candidate_user_id==user["user_id"],SavedJob.job_id==job_id).first()
        if not row:raise HTTPException(409,"İlan kaydı başka bir işlemle değişti. Listeyi yenileyin.")
    db.refresh(row)
    return pack_items(db,user,[row])[0]


@router.delete("/candidate/saved-jobs/{job_id}")
def remove_saved(job_id:int,user=Depends(candidate),db:Session=Depends(get_db)):
    if not 0<job_id<=2147483647:raise HTTPException(404,"İlan bulunamadı.")
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    db.query(SavedJob).filter(SavedJob.candidate_user_id==user["user_id"],SavedJob.job_id==job_id).delete(synchronize_session=False)
    db.commit()
    return {"ok":True}
