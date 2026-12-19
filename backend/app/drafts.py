"""Private, versioned application drafts. Saving never creates an application."""
import json
from datetime import datetime
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Query
from pydantic import BaseModel,ConfigDict,Field,StrictInt,field_validator
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from .names import person_name
from .database import get_db
from .models import ApplicationDraft,Application,Job,CandidateCV
from .security import current_user
from .job_workflow import get_job,require_open,lock_open_job,snapshot
from .cv_library import owned_cv,document_text
from .matcher import match_cv
from .cv_parser import split_sections

router=APIRouter()

def candidate(user=Depends(current_user)):
    if user["role"]!="candidate":raise HTTPException(403,"Bu alan aday hesaplarına özeldir.")
    return user

class DraftBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    request_id: UUID
    expected_version: StrictInt=Field(ge=0,le=2147483646)
    job_version: StrictInt=Field(ge=1,le=2147483647)
    cv_id: StrictInt|None=Field(default=None,ge=1,le=2147483647)
    full_name: str=Field(min_length=3,max_length=160)
    cover_letter: str=Field(default="",max_length=6000)

    @field_validator("full_name")
    @classmethod
    def normalize_name(cls,value):
        return person_name(value)

class SubmitDraft(BaseModel):
    model_config=ConfigDict(extra="forbid")
    request_id: UUID
    expected_version: StrictInt=Field(ge=1,le=2147483646)
    job_version: StrictInt=Field(ge=1,le=2147483647)

def owned(db,user,draft_id):
    row=db.query(ApplicationDraft).filter(ApplicationDraft.id==draft_id,ApplicationDraft.candidate_user_id==user["user_id"]).first() if 0<draft_id<=2147483647 else None
    if not row:raise HTTPException(404,"Taslak bulunamadı.")
    return row

def pack(db,row):
    job=db.get(Job,row.job_id);document=db.get(CandidateCV,row.cv_id) if row.cv_id else None
    available=False
    if job:
        try:require_open(job);available=True
        except HTTPException:pass
    return {"id":row.id,"job_id":row.job_id,"job_title":json.loads(row.job_snapshot_json).get("title","Pozisyon"),"job_version":row.job_version,"current_job_version":job.version if available else None,
            "cv_id":row.cv_id,"cv_title":document.title if document else None,"full_name":person_name(row.full_name),"cover_letter":row.cover_letter,"version":row.version,"available":available,"updated_at":row.updated_at.isoformat()+"Z"}

@router.get("/candidate/drafts")
def list_drafts(user=Depends(candidate),db:Session=Depends(get_db)):
    rows=db.query(ApplicationDraft).filter(ApplicationDraft.candidate_user_id==user["user_id"],ApplicationDraft.submitted_application_id.is_(None)).order_by(ApplicationDraft.updated_at.desc(),ApplicationDraft.id.desc()).all()
    return {"items":[pack(db,row) for row in rows]}

@router.get("/candidate/drafts/{draft_id}")
def get_draft(draft_id:int,user=Depends(candidate),db:Session=Depends(get_db)):
    row=owned(db,user,draft_id)
    if row.submitted_application_id:raise HTTPException(409,"Bu taslak başvuruya dönüştürülmüş. Başvurularım alanını açın.")
    return pack(db,row)

@router.put("/candidate/jobs/{job_id}/draft")
def save_draft(job_id:int,body:DraftBody,user=Depends(candidate),db:Session=Depends(get_db)):
    job=get_job(db,job_id);require_open(job,body.job_version)
    if body.cv_id:owned_cv(db,user,body.cv_id)
    payload=json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)
    receipt=db.query(ApplicationDraft).filter(ApplicationDraft.last_request_id==str(body.request_id)).first()
    if receipt:
        if receipt.candidate_user_id!=user["user_id"] or receipt.job_id!=job_id or receipt.last_payload_json!=payload:raise HTTPException(409,"Bu işlem anahtarı farklı içerikle kullanılmış.")
        if receipt.submitted_application_id:raise HTTPException(409,"Taslak zaten başvuruya dönüştürülmüş.")
        return pack(db,receipt)
    row=db.query(ApplicationDraft).filter(ApplicationDraft.candidate_user_id==user["user_id"],ApplicationDraft.job_id==job_id).first()
    if row and row.submitted_application_id:
        raise HTTPException(409,"Bu pozisyon için taslak başvurunuz gönderilmiş. Başvurularım alanını kontrol edin.")
    values={"cv_id":body.cv_id,"full_name":body.full_name,"cover_letter":body.cover_letter,"job_version":job.version,"job_snapshot_json":json.dumps(snapshot(job),ensure_ascii=False),"last_request_id":str(body.request_id),"last_payload_json":payload,"updated_at":datetime.utcnow()}
    if row:
        if db.query(ApplicationDraft).filter(ApplicationDraft.id==row.id,ApplicationDraft.version==body.expected_version,ApplicationDraft.submitted_application_id.is_(None)).update({**values,"version":body.expected_version+1},synchronize_session=False)!=1:
            db.rollback();raise HTTPException(409,"Taslak başka bir sekmede değişti. Kaydı yeniden yükleyin.")
        db.flush();db.refresh(row)
    else:
        if body.expected_version!=0:raise HTTPException(409,"Taslak sürümü değişmiş. Kaydı yeniden yükleyin.")
        if db.query(ApplicationDraft).filter(ApplicationDraft.candidate_user_id==user["user_id"],ApplicationDraft.submitted_application_id.is_(None)).count()>=50:raise HTTPException(409,"En fazla 50 açık taslak saklayabilirsiniz.")
        row=ApplicationDraft(candidate_user_id=user["user_id"],job_id=job_id,version=1,**values);db.add(row)
    try:db.commit()
    except IntegrityError:db.rollback();raise HTTPException(409,"Taslak eş zamanlı kaydedildi. Kaydı yeniden yükleyin.")
    return pack(db,row)

@router.delete("/candidate/drafts/{draft_id}")
def delete_draft(draft_id:int,expected_version:int=Query(ge=1),user=Depends(candidate),db:Session=Depends(get_db)):
    row=owned(db,user,draft_id)
    count=db.query(ApplicationDraft).filter(ApplicationDraft.id==row.id,ApplicationDraft.version==expected_version,ApplicationDraft.submitted_application_id.is_(None)).delete(synchronize_session=False)
    if count!=1:db.rollback();raise HTTPException(409,"Taslak değişmiş veya gönderilmiş. Listeyi yenileyin.")
    db.commit();return {"ok":True}

@router.post("/candidate/drafts/{draft_id}/submit")
def submit_draft(draft_id:int,body:SubmitDraft,user=Depends(candidate),db:Session=Depends(get_db)):
    from .main import application_dict
    row=owned(db,user,draft_id)
    if row.submitted_application_id:
        if row.submission_request_id==str(body.request_id) and row.version==body.expected_version+1 and row.job_version==body.job_version:return application_dict(db.get(Application,row.submitted_application_id))
        raise HTTPException(409,"Taslak için başvuru zaten gönderilmiş.")
    job=get_job(db,row.job_id);require_open(job,body.job_version)
    if row.job_version!=job.version:raise HTTPException(409,"İlan değişti. Taslağı güncel koşullarla yeniden kaydedin.")
    if not row.cv_id:raise HTTPException(422,"Başvuru için kayıtlı bir CV seçin.")
    document=owned_cv(db,user,row.cv_id,with_content=True)
    lock_open_job(db,job.id,job.version)
    if db.query(ApplicationDraft).filter(ApplicationDraft.id==row.id,ApplicationDraft.version==body.expected_version,ApplicationDraft.submitted_application_id.is_(None)).update({"version":body.expected_version+1},synchronize_session=False)!=1:
        db.rollback();raise HTTPException(409,"Taslak güncellenmiş veya gönderilmiş. Kaydı yeniden yükleyin.")
    text=document_text(document)
    result=match_cv(text,job.description,json.loads(job.skills_json or "[]"))
    item=Application(job_id=job.id,candidate_user_id=user["user_id"],full_name=row.full_name,email=user["sub"],cv_filename=document.filename,cv_content=document.content,cv_text=text,cover_letter=row.cover_letter,job_snapshot_json=json.dumps(snapshot(job),ensure_ascii=False),sections_json=json.dumps(split_sections(text),ensure_ascii=False),score=result["score"],skill_score=result["skill_score"],semantic_score=result["semantic_score"],matched_json=json.dumps(result["matched_skills"]),missing_json=json.dumps(result["missing_skills"]),extra_json=json.dumps(result["extra_skills"]),summary=result["summary"],stage="basvuru")
    db.add(item);db.flush();db.refresh(row);row.submitted_application_id=item.id;row.submission_request_id=str(body.request_id);row.updated_at=datetime.utcnow()
    try:db.commit()
    except IntegrityError:db.rollback();raise HTTPException(409,"Gönderim tamamlanamadı. Taslağı yeniden kontrol edin.")
    db.refresh(item);return application_dict(item)
