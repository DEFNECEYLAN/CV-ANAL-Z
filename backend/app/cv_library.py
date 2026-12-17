import hashlib
import json
import re
from pathlib import Path
from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import defer
from .cv_parser import extract_text, split_sections
from .models import CandidateCV, User
from .runtime import ON_VERCEL

MAX_FILE_BYTES=(4 if ON_VERCEL else 5)*1024*1024
MAX_FILES=20
MAX_BYTES=50*1024*1024
MIME={".pdf":"application/pdf",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",".txt":"text/plain; charset=utf-8"}


def document_text(doc):
    # Re-read library originals with the current parser. Older cached extraction
    # must not make a new analysis or application silently use missing tables.
    # Historical submitted applications keep their saved text and scores.
    try:
        return extract_text(doc.filename, doc.content)
    except Exception as exc:
        raise HTTPException(422,"Kayıtlı CV okunamadı. Metin içeren güncel bir kopyasını yükleyin.") from exc

def owned_cv(db,user,cv_id,with_content=False):
    if not 0<cv_id<=2147483647: raise HTTPException(404,"CV bulunamadı")
    query=db.query(CandidateCV).filter(CandidateCV.id==cv_id,CandidateCV.candidate_user_id==user["user_id"])
    if not with_content: query=query.options(defer(CandidateCV.content))
    doc=query.first()
    if not doc: raise HTTPException(404,"CV bulunamadı")
    return doc

def metadata(doc):
    return {"id":doc.id,"title":doc.title,"filename":doc.filename,"byte_size":doc.byte_size,"created_at":doc.created_at.isoformat()+"Z"}

async def parse_upload(cv):
    payload=await cv.read(MAX_FILE_BYTES+1)
    if len(payload)>MAX_FILE_BYTES: raise HTTPException(413,f"CV dosyası {MAX_FILE_BYTES//1024//1024} MB sınırını aşıyor")
    filename=re.split(r"[/\\]",cv.filename or "cv.pdf")[-1]
    filename=re.sub(r"[\x00-\x1f\x7f]","",filename)
    filename=re.sub(r'[:*?"<>|]',"_",filename)
    suffix=Path(filename).suffix.lower()
    if suffix not in MIME: raise HTTPException(422,"Yalnızca PDF, DOCX veya TXT özgeçmiş yüklenebilir.")
    filename=(Path(filename).stem[:160] or "ozgecmis")+suffix
    try: text=extract_text(filename,payload)
    except Exception as exc: raise HTTPException(422,"CV okunamadı. Geçerli ve metin içeren bir PDF, DOCX veya TXT dosyası yükleyin.") from exc
    return filename,payload,text

async def store_cv(db,user,title,cv):
    title=title.strip()
    if not 3<=len(title)<=120: raise HTTPException(422,"Belge adı 3–120 karakter olmalı.")
    filename,payload,text=await parse_upload(cv)
    digest=hashlib.sha256(payload).hexdigest()
    # Serialize quota checks for this account, including concurrent uploads.
    db.query(User).filter(User.id==user["user_id"]).update({"name":User.name},synchronize_session=False)
    existing=db.query(CandidateCV).filter(CandidateCV.candidate_user_id==user["user_id"],CandidateCV.sha256==digest).first()
    if existing: return existing,True
    count,size=db.query(func.count(CandidateCV.id),func.coalesce(func.sum(CandidateCV.byte_size),0)).filter(CandidateCV.candidate_user_id==user["user_id"]).one()
    if count>=MAX_FILES or size+len(payload)>MAX_BYTES:
        raise HTTPException(409,"CV kütüphanesi sınırına ulaştınız. Kullanmadığınız bir belgeyi silip yeniden deneyin.")
    doc=CandidateCV(candidate_user_id=user["user_id"],title=title,filename=filename,content=payload,byte_size=len(payload),sha256=digest,extracted_text=text,sections_json=json.dumps(split_sections(text),ensure_ascii=False))
    db.add(doc);db.commit();db.refresh(doc)
    return doc,False
