from .locations import job_location
import json
from typing import Annotated, Literal
from uuid import UUID, uuid4
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import secrets
from threading import Lock
from time import monotonic
from collections import OrderedDict
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, Request, Response, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from .names import person_name
from pydantic import BaseModel, EmailStr, Field, StrictInt, ConfigDict, model_validator, field_validator
from sqlalchemy.exc import IntegrityError
from starlette.responses import JSONResponse, StreamingResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
import os
from sqlalchemy import or_, and_, func
from sqlalchemy.orm import Session, joinedload, selectinload, defer

from .cv_parser import extract_text, split_sections
from .request_limits import RequestBodyLimit
from .database import UPLOAD_DIR, Base, engine, get_db, migrate_assessments
from .exam_gen import generate_questions, pack_question
from .exam_grade import grade
from .gap import build_gap
from .matcher import match_cv
from .accounts import router as accounts_router
from .drafts import router as drafts_router
from .calendar import router as calendar_router
from .notifications import router as notifications_router
from .notification_events import assessment_submitted
from .withdrawals import router as withdrawals_router,lock_active_application
from .saved_jobs import router as saved_jobs_router
from .profiles import router as profiles_router
from .messages import router as messages_router
from .interviews import router as interviews_router
from .interview_workspace import router as interview_workspace_router
from .explanation import explain_cv
from .cv_comparison import analyze_document, compare_documents
from .process_history import record_transition, timeline
from .candidate_tracking import migrate_candidate_ownership, owns_exam
from .cv_library import document_text, owned_cv, metadata as cv_metadata, store_cv, parse_upload, MIME, MAX_FILES, MAX_BYTES, MAX_FILE_BYTES
from .job_workflow import migrate_job_workflow, job_state, snapshot, application_basis, get_job, require_open, lock_open_job, edit_job, save_revision, repeated_revision
from .models import Application, Assessment, ExamAnswer, ExamQuestion, Job, User, RecruiterReview, JobRevision, CandidateCV, ApplicationDraft
from .security import COOKIE, ORIGINS, PRODUCTION, DUMMY_HASH, hash_password, verify_password, current_user, issue_session, rate_principal
from .runtime import ON_VERCEL,DEPLOYED

STAGES = ("basvuru", "on_eleme", "sinav", "mulakat", "teklif", "elendi", "geri_cekildi")

@asynccontextmanager
async def lifespan(app):
    from .schema import initialize_database,require_schema
    if DEPLOYED or engine.dialect.name=="postgresql":require_schema(engine)
    else:initialize_database(engine)
    yield

app = FastAPI(title="CvDoJo", version="1.0.0", lifespan=lifespan,
              docs_url=None if PRODUCTION else "/docs", redoc_url=None)
app.include_router(accounts_router)
app.include_router(drafts_router)
app.include_router(calendar_router)
app.include_router(interviews_router)
app.include_router(interview_workspace_router)
app.include_router(messages_router)
app.include_router(profiles_router)
app.include_router(saved_jobs_router)
app.include_router(withdrawals_router)
app.include_router(notifications_router)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type", "X-CVDoJo-Request"])
app.add_middleware(RequestBodyLimit)
if not ON_VERCEL:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(","))

# Single-process limits; production reverse proxy must also enforce shared limits.
_buckets = OrderedDict()
_rate_lock = Lock()
_API_RATE_LIMIT = 120
@app.middleware("http")
async def security_headers(request: Request, call_next):
    if request.method in {"POST", "PATCH", "DELETE", "PUT"}:
        if request.headers.get("origin") not in (None, *ORIGINS) or request.headers.get("x-cvdojo-request") != "1":
            return JSONResponse({"detail": "İstek kaynağı doğrulanamadı."}, status_code=403)
        try:
            length = int(request.headers.get("content-length", "0"))
        except ValueError:
            return JSONResponse({"detail": "Geçersiz istek."}, status_code=400)
        if length > 6 * 1024 * 1024:
            return JSONResponse({"detail": "İstek boyutu sınırı aşıldı."}, status_code=413)
    now = monotonic()
    is_auth = request.method == "POST" and request.url.path in {"/auth/login", "/auth/register","/auth/password/forgot","/auth/password/reset","/auth/email/verify","/account/password","/account/email/verify-request"}
    principal = "ip:" + (request.client.host if request.client else "unknown") if is_auth else rate_principal(request)
    key = (principal, "auth" if is_auth else "api")
    with _rate_lock:
        count, until = _buckets.get(key, (0, now + 60))
        if now > until:
            count, until = 0, now + 60
        limited = count >= (15 if key[1] == "auth" else _API_RATE_LIMIT)
        _buckets[key] = (count + 1, until)
        _buckets.move_to_end(key)
        while len(_buckets) > 10000:
            _buckets.popitem(last=False)
    if limited:
        return JSONResponse({"detail": "Çok fazla istek. Bir dakika sonra yeniden deneyin."}, status_code=429, headers={"Retry-After": "60"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.exception_handler(RequestValidationError)
async def account_validation_error(request: Request, error: RequestValidationError):
    if request.url.path in {"/auth/register", "/auth/login", "/account/password", "/auth/password/reset"}:
        return JSONResponse(status_code=422, content={"detail": [
            {key: item[key] for key in ("loc", "msg", "type") if key in item}
            for item in error.errors()
        ]})
    return await request_validation_exception_handler(request, error)

class LoginBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)

from .password_policy import validate_new_password

class RegisterBody(LoginBody):
    name: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=8)

    @field_validator("name")
    @classmethod
    def normalize_name(cls,value):
        value=person_name(value)
        if not 3<=len(value)<=120:raise ValueError("Ad soyad 3–120 karakter arasında olmalı.")
        return value

    @field_validator("password")
    @classmethod
    def password_policy(cls, value: str) -> str:
        return validate_new_password(value)


class JobBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    request_id: UUID = Field(default_factory=uuid4)
    title: str = Field(min_length=3, max_length=180)
    department: str = Field(min_length=1, max_length=120)
    level: str = Field(min_length=1, max_length=40)
    location: str = Field(default="Belirtilmedi", max_length=120)
    description: str = Field(default="", max_length=12000)
    skills: list[str] = Field(default_factory=list, max_length=50)
    preferred_skills: list[str] = Field(default_factory=list,max_length=50)
    work_mode: Literal["unspecified","onsite","hybrid","remote"] = "unspecified"
    employment_type: Literal["unspecified","full_time","part_time","contract","internship"] = "unspecified"
    application_deadline: date | None = None

    @model_validator(mode="after")
    def consistent_location(self):
        marker={"uzaktan":"remote","remote":"remote","hibrit":"hybrid","hybrid":"hybrid"}.get(self.location.strip().casefold().replace("\u0307",""))
        if marker and self.work_mode not in {"unspecified",marker}:
            raise ValueError("Konum ve çalışma biçimi çelişiyor. Uzaktan/Hibrit bilgisini çalışma biçimiyle eşleştirin veya konuma şehir yazın.")
        self.location=job_location(self.location,self.work_mode)
        return self

    @field_validator("skills","preferred_skills")
    @classmethod
    def clean_skills(cls, skills):
        result=[]
        for raw in skills:
            value=raw.strip()
            if not value or len(value)>80:
                raise ValueError("Yetkinlikler 1–80 karakter arasında olmalı.")
            if value.casefold() not in {item.casefold() for item in result}:
                result.append(value)
        return result


class JobUpdateBody(JobBody):
    expected_version: StrictInt = Field(ge=1, le=2147483647)
    status: Literal["draft", "published", "closed"]
    reason: str = Field(min_length=10,max_length=2000)


class CVTitleBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    title: str = Field(min_length=3,max_length=120)


class CVAnalysisBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    job_id: StrictInt = Field(ge=1,le=2147483647)
    job_version: StrictInt = Field(ge=1,le=2147483647)


class CVComparisonBody(CVAnalysisBody):
    cv_ids: list[Annotated[StrictInt, Field(ge=1, le=2147483647)]] = Field(min_length=2, max_length=2)

    @field_validator("cv_ids")
    @classmethod
    def distinct_documents(cls, values):
        if values[0] == values[1]:
            raise ValueError("İki farklı CV seçmelisiniz.")
        return values


class CompareBody(BaseModel):
    application_ids: list[StrictInt] = Field(min_length=2, max_length=3, strict=True)


class RatingBody(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    score: StrictInt=Field(ge=1,le=5)
    evidence: str=Field(min_length=10,max_length=1500)


class ReviewBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    request_id: UUID
    note: str = Field(min_length=10, max_length=6000)
    strengths: str = Field(default="", max_length=2000)
    verification: str = Field(default="", max_length=2000)
    decision: Literal["undecided", "advance", "hold", "reject"] = "undecided"
    rationale: str = Field(default="", max_length=3000)
    ratings: dict[Literal["technical","communication","problem_solving"],RatingBody] = Field(default_factory=dict)

    @model_validator(mode="after")
    def require_rationale(self):
        if self.decision != "undecided" and len(self.rationale) < 10:
            raise ValueError("Karar için en az 10 karakterlik gerekçe gerekli.")
        return self


class StageBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    stage: Literal["basvuru", "on_eleme", "sinav", "mulakat", "teklif", "elendi"]
    expected_stage: Literal["basvuru", "on_eleme", "sinav", "mulakat", "teklif", "elendi"]
    reason: str = Field(min_length=10, max_length=2000)
    request_id: UUID


class AnswerIn(BaseModel):
    question_id: int
    body: str = Field(max_length=4000)


class SubmitBody(BaseModel):
    answers: list[AnswerIn] = Field(max_length=30)


class SelfExamBody(BaseModel):
    full_name: str = Field(min_length=3, max_length=160)
    email: EmailStr


def require_recruiter(payload: dict = Depends(current_user)) -> dict:
    if payload.get("role") != "recruiter":
        raise HTTPException(status_code=403, detail="Bu işlem İK paneline özel")
    return payload


def job_dict(job: Job, application_count: int | None = None) -> dict:
    data = {
        "id": job.id,
        "title": job.title,
        "department": job.department,
        "level": job.level,
        "location": job_location(job.location,job.work_mode),
        "description": job.description,
        "skills": json.loads(job.skills_json or "[]"),
        "preferred_skills": json.loads(job.preferred_skills_json or "[]"),
        "work_mode":job.work_mode,"employment_type":job.employment_type,
        "application_deadline":job.application_deadline.isoformat() if job.application_deadline else None,
        "created_at": job.created_at.isoformat(),
        "status": job.status, "version": job.version,
        "updated_at": (job.updated_at or job.created_at).isoformat()+"Z",
    }
    if application_count is not None:
        data["application_count"] = application_count
    return data


def application_dict(item: Application, include_explanation: bool = True) -> dict:
    basis = application_basis(item)
    required = basis["skills"]
    level = basis["level"]
    submitted = [exam for exam in item.assessments if exam.status == "submitted"]
    latest = item.assessments[-1] if item.assessments else None
    exam_score = submitted[-1].score if submitted else None
    composite = round(item.score * 0.6 + exam_score * 0.4, 1) if exam_score is not None else None
    explanation = explain_cv(item.cv_text or "", basis["description"], required,
                            {"score": item.score, "skill_score": item.skill_score, "semantic_score": item.semantic_score}) if include_explanation else None
    return {
        "id": item.id,
        "job_id": item.job_id,
        "job_title": basis["title"],
        "job_basis": basis,
        "full_name": person_name(item.full_name),
        "email": item.email,
        "cv_filename": item.cv_filename,
        "cover_letter":item.cover_letter,
        "cv_text": item.cv_text,
        "sections": json.loads(item.sections_json or "{}"),
        "score": item.score,
        "skill_score": item.skill_score,
        "semantic_score": item.semantic_score,
        "matched_skills": json.loads(item.matched_json or "[]"),
        "missing_skills": json.loads(item.missing_json or "[]"),
        "extra_skills": json.loads(item.extra_json or "[]"),
        "summary": (f"Değerlendirmeye esas ilan koşulları için CV’de {explanation['direct_count']} doğrudan metinsel eşleşme, "
                    f"{explanation['inferred_count']} ilişkili teknolojiden çıkarım bulundu. "
                    f"{explanation['missing_count']} gereksinim için CV’de kanıt bulunamadı. "
                    "Bu sonuç beceri düzeyini doğrulamaz.") if explanation else item.summary,
        **({"explanation": explanation} if explanation else {}),
        "gap": build_gap(item.cv_text or "", required, level),
        "exam_id": latest.id if latest else None,
        "exam_status": latest.status if latest else None,
        "exam_score": exam_score,
        "composite_score": composite,
        "stage": item.stage,
        "created_at": item.created_at.isoformat(),
    }


def exam_payload(exam: Assessment, reveal: bool) -> dict:
    deadline = None
    if exam.started_at:
        deadline = (exam.started_at + timedelta(seconds=exam.duration_seconds)).isoformat() + "Z"
    questions = []
    for question in sorted(exam.questions, key=lambda item: item.position):
        entry = {
            "id": question.id,
            "kind": question.kind,
            "skill": question.skill,
            "prompt": question.prompt,
            "points": question.points,
            "options": json.loads(question.options_json or "[]") if question.kind == "mcq" else [],
            "starter": "",
            "language": "",
        }
        if question.kind == "code":
            entry["starter"] = json.loads(question.options_json or "{}").get("starter", "")
            entry["language"] = json.loads(question.answer_key or "{}").get("language", "")
        if reveal and question.answer:
            entry["body"] = question.answer.body
            entry["awarded"] = question.answer.score
            entry["feedback"] = question.answer.feedback
            entry["similarity"] = question.answer.similarity
            entry["flagged"] = bool(question.answer.flagged)
        questions.append(entry)
    return {
        "id": exam.id,
        "application_id": exam.application_id,
        "candidate": exam.candidate_name or (exam.application.full_name if exam.application else "Aday"),
        "job_title": exam.job.title if exam.job else (application_basis(exam.application)["title"] if exam.application else ""),
        "self_test": bool(exam.self_test),
        "level": exam.level,
        "status": exam.status,
        "duration_seconds": exam.duration_seconds,
        "started_at": exam.started_at.isoformat() + "Z" if exam.started_at else None,
        "deadline": deadline,
        "tab_switches": exam.tab_switches,
        "overtime": bool(exam.overtime),
        "score": exam.score if exam.status == "submitted" else None,
        "questions": questions,
    }


@app.get("/health")
def health():
    return {"status": "ok", "service": "cvdojo"}

@app.post("/auth/login")
def login(body: LoginBody, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower().strip()).first()
    valid = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        raise HTTPException(401, "E-posta veya şifre hatalı")
    return issue_session(user, response, db)

@app.post("/auth/register", status_code=201)
def register(body: RegisterBody, response: Response, db: Session = Depends(get_db)):
    user = User(name=person_name(body.name), email=body.email.lower(), password_hash=hash_password(body.password), role="candidate")
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Hesap oluşturulamadı. Bilgilerinizi kontrol edin veya giriş yapın.")
    return issue_session(user, response, db)

@app.get("/auth/me")
def me(user: dict = Depends(current_user)):
    return {"token": "", "name": user["name"], "email": user["sub"], "role": user["role"]}

@app.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    from .models import AuthSession
    from .security import SECRET
    import jwt
    try:
        payload = jwt.decode(request.cookies.get(COOKIE, ""), SECRET, algorithms=["HS256"], audience="cvdojo")
        db.query(AuthSession).filter(AuthSession.id == payload.get("jti")).delete()
        db.commit()
    except jwt.PyJWTError:
        pass
    response.delete_cookie(COOKIE, path="/", secure=PRODUCTION, httponly=True, samesite="strict")
    return {"ok": True}


@app.get("/jobs")
def list_jobs(db: Session = Depends(get_db)):
    return [job_dict(job) for job in db.query(Job).filter(Job.status=="published",or_(Job.application_deadline.is_(None),Job.application_deadline>=datetime.now(timezone(timedelta(hours=3))).date())).order_by(Job.id.asc()).all()]


@app.get("/recruiter/jobs")
def recruiter_jobs(_: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    rows=db.query(Job,func.count(Application.id)).outerjoin(Application,Application.job_id==Job.id).group_by(Job.id).order_by(Job.id.desc()).all()
    return [job_dict(job,count) for job,count in rows]


@app.post("/jobs")
def create_job(body: JobBody, user: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    data=body.model_dump(mode="json",exclude={"request_id"})
    repeated=repeated_revision(db,body.request_id,user,{**data,"status":"draft"},"Taslak ilan oluşturuldu.")
    if repeated:
        return job_dict(repeated,len(repeated.applications))
    skills=data.pop("skills")
    preferred=data.pop("preferred_skills")
    if data.get("application_deadline"):data["application_deadline"]=date.fromisoformat(data["application_deadline"])
    job=Job(**data,skills_json=json.dumps(skills,ensure_ascii=False),preferred_skills_json=json.dumps(preferred,ensure_ascii=False),status="draft",version=1)
    db.add(job);db.flush()
    save_revision(db,job,{},job_state(job),user,"Taslak ilan oluşturuldu.",body.request_id,"created")
    db.commit();db.refresh(job)
    return job_dict(job,0)


@app.patch("/jobs/{job_id}")
def update_job(job_id: int,body: JobUpdateBody,user: dict = Depends(require_recruiter),db: Session = Depends(get_db)):
    job=edit_job(db,get_job(db,job_id),body,user)
    return job_dict(job,len(job.applications))


@app.get("/jobs/{job_id}/history")
def job_history(job_id: int,before_id: int | None = Query(default=None,gt=0,le=2147483647),limit: int = Query(default=20,ge=1,le=50),
                _: dict = Depends(require_recruiter),db: Session = Depends(get_db)):
    get_job(db,job_id)
    query=db.query(JobRevision).filter(JobRevision.job_id==job_id)
    if before_id is not None: query=query.filter(JobRevision.id<before_id)
    rows=query.order_by(JobRevision.id.desc()).limit(limit+1).all()
    return {"items":[{"id":row.id,"version":row.version,"author_name":row.author_name,"action":row.action,
             "reason":row.reason,"created_at":row.created_at.isoformat()+"Z", "before":json.loads(row.before_json),"after":json.loads(row.after_json)} for row in rows[:limit]],
            "next_cursor":rows[limit-1].id if len(rows)>limit else None}


def require_candidate(user: dict = Depends(current_user)) -> dict:
    if user["role"] != "candidate":
        raise HTTPException(403,"Bu alan aday hesaplarına özeldir.")
    return user


def candidate_application_summary(item: Application) -> dict:
    basis=application_basis(item)
    latest=max(item.assessments,key=lambda exam:exam.id,default=None)
    return {"id":item.id,"job_id":item.job_id,"job_title":basis["title"],"stage":item.stage,
            "created_at":item.created_at.isoformat()+"Z","score":item.score,
            "job_status":item.job.status if item.job else "closed",
            "exam_id":latest.id if latest else None,"exam_status":latest.status if latest else None,
            "exam_score":latest.score if latest and latest.status=="submitted" else None}


@app.get("/candidate/cvs")
def cv_library(user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    rows=db.query(CandidateCV).options(defer(CandidateCV.content),defer(CandidateCV.extracted_text),defer(CandidateCV.sections_json)).filter(CandidateCV.candidate_user_id==user["user_id"]).order_by(CandidateCV.id.desc()).all()
    return {"items":[cv_metadata(doc) for doc in rows],"used_bytes":sum(doc.byte_size for doc in rows),"max_bytes":MAX_BYTES,"max_files":MAX_FILES,"max_file_bytes":MAX_FILE_BYTES}


@app.post("/candidate/cvs",status_code=201)
async def upload_library_cv(title:str=Form(...,min_length=3,max_length=120),cv:UploadFile=File(...),user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    doc,duplicate=await store_cv(db,user,title,cv)
    return {"document":cv_metadata(doc),"already_exists":duplicate}


@app.post("/candidate/cvs/compare")
def compare_library_cvs(body:CVComparisonBody,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    documents=[owned_cv(db,user,cv_id) for cv_id in body.cv_ids]
    job=get_job(db,body.job_id)
    require_open(job,body.job_version)
    return compare_documents(documents,snapshot(job,"analysis"))


@app.get("/candidate/cvs/{cv_id}")
def get_library_cv(cv_id:int,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    doc=owned_cv(db,user,cv_id,with_content=True)
    text=document_text(doc)
    return {**cv_metadata(doc),"extracted_text":text,"sections":split_sections(text)}


@app.get("/candidate/cvs/{cv_id}/download")
def download_library_cv(cv_id:int,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    from urllib.parse import quote
    doc=owned_cv(db,user,cv_id,with_content=True)
    payload=doc.content
    return StreamingResponse((payload[offset:offset+65536] for offset in range(0,len(payload),65536)),media_type=MIME[Path(doc.filename).suffix],headers={"Content-Disposition":"attachment; filename*=UTF-8''"+quote(doc.filename,safe=""),"Content-Security-Policy":"sandbox","Cache-Control":"no-store"})


@app.patch("/candidate/cvs/{cv_id}")
def rename_library_cv(cv_id:int,body:CVTitleBody,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    doc=owned_cv(db,user,cv_id);doc.title=body.title;db.commit();db.refresh(doc)
    return cv_metadata(doc)


@app.delete("/candidate/cvs/{cv_id}")
def delete_library_cv(cv_id:int,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    doc=owned_cv(db,user,cv_id)
    db.query(ApplicationDraft).filter(ApplicationDraft.cv_id==doc.id,ApplicationDraft.submitted_application_id.is_(None)).update({"cv_id":None,"version":ApplicationDraft.version+1},synchronize_session=False)
    db.query(ApplicationDraft).filter(ApplicationDraft.cv_id==doc.id,ApplicationDraft.submitted_application_id.is_not(None)).update({"cv_id":None},synchronize_session=False)
    db.delete(doc);db.commit()
    return {"ok":True}


@app.post("/candidate/cvs/{cv_id}/analyze")
def analyze_library_cv(cv_id:int,body:CVAnalysisBody,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    doc=owned_cv(db,user,cv_id)
    job=get_job(db,body.job_id);require_open(job,body.job_version)
    return analyze_document(doc,snapshot(job,"analysis"))


@app.get("/candidate/applications")
def candidate_applications(stage: Literal["basvuru","on_eleme","sinav","mulakat","teklif","elendi","geri_cekildi"] | None = None,
        before_id: int | None = Query(default=None,gt=0,le=2147483647),limit: int = Query(default=20,ge=1,le=50),
        user: dict = Depends(require_candidate),db: Session = Depends(get_db)):
    query=db.query(Application).options(joinedload(Application.job),joinedload(Application.assessments)).filter(Application.candidate_user_id==user["user_id"])
    if stage is not None: query=query.filter(Application.stage==stage)
    if before_id is not None: query=query.filter(Application.id<before_id)
    rows=query.order_by(Application.id.desc()).limit(limit+1).all()
    return {"items":[candidate_application_summary(item) for item in rows[:limit]],
            "next_cursor":rows[limit-1].id if len(rows)>limit else None}


@app.get("/candidate/applications/{application_id}")
def candidate_application(application_id:int,user:dict=Depends(require_candidate),db:Session=Depends(get_db)):
    if not 0<application_id<=2147483647:
        raise HTTPException(404,"Başvuru bulunamadı")
    item=db.query(Application).options(joinedload(Application.job),joinedload(Application.assessments)).filter(Application.id==application_id,Application.candidate_user_id==user["user_id"]).first()
    if not item: raise HTTPException(404,"Başvuru bulunamadı")
    detail=application_dict(item)
    # Explicit candidate projection: internal notes, transition reasons, recruiter
    # identities and hiring/composite scores never enter this response.
    public={key:detail[key] for key in ("job_basis","cv_filename","skill_score","semantic_score","summary","matched_skills","missing_skills","extra_skills","explanation","cover_letter")}
    return {**candidate_application_summary(item),**public}


@app.get("/applications")
def list_applications(_: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    rows = (
        db.query(Application)
        .options(joinedload(Application.job),selectinload(Application.assessments))
        .order_by(Application.score.desc(), Application.id.desc())
        .all()
    )
    return [application_dict(item, include_explanation=False) for item in rows]


@app.post("/applications/compare")
def compare_applications(body: CompareBody, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    ids = body.application_ids
    if len(set(ids)) != len(ids) or any(item <= 0 or item > 2147483647 for item in ids):
        raise HTTPException(422, "Karşılaştırma için 2 veya 3 farklı başvuru seçin.")
    rows = (db.query(Application)
            .options(joinedload(Application.job), joinedload(Application.assessments))
            .filter(Application.id.in_(ids)).all())
    if len(rows) != len(ids):
        raise HTTPException(404, "Seçilen başvurulardan biri bulunamadı. Seçiminizi yenileyin.")
    if len({row.job_id for row in rows}) != 1:
        raise HTTPException(422, "Yalnızca aynı pozisyona yapılan başvurular karşılaştırılabilir.")
    if len({row.email.strip().lower() for row in rows}) != len(rows):
        raise HTTPException(422, "Aynı adayın farklı başvurularını birlikte seçemezsiniz.")
    by_id = {row.id: row for row in rows}
    ordered = [by_id[item] for item in ids]
    job = ordered[0].job
    if not job:
        raise HTTPException(404, "Pozisyon bulunamadı.")
    candidates = []
    for row in ordered:
        detail = application_dict(row)
        # Expose only comparison fields; the full CV and contact details stay
        # on the separately authorized application-detail endpoint.
        candidate = {key: detail[key] for key in (
            "id", "full_name", "stage", "score", "skill_score", "semantic_score",
            "exam_score", "exam_status", "composite_score", "explanation", "job_basis")}
        topics = []
        for entry in detail["explanation"]["skills"]:
            if entry["status"] == "missing":
                topics.append({"skill": entry["skill"], "reason": "CV’de kanıt bulunamadı",
                               "question": f"{entry['skill']} kullandığınız bir çalışma veya uygulama örneğini paylaşabilir misiniz?"})
            elif entry["status"] == "inferred":
                topics.append({"skill": entry["skill"], "reason": "Eşleşme ilişkili teknolojiden çıkarıldı",
                               "question": f"{entry['skill']} bilgisini hangi görevlerde ve ne düzeyde kullandığınızı anlatabilir misiniz?"})
        candidate["interview_topics"] = topics
        candidates.append(candidate)
    return {"job": job_dict(job), "candidates": candidates,
            "skills": list(dict.fromkeys(entry["skill"] for candidate in candidates for entry in candidate["explanation"]["skills"]))}


@app.get("/applications/{application_id}")
def get_application(application_id: int, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    return application_dict(item)


def _review_dict(review: RecruiterReview) -> dict:
    return {"id": review.id, "application_id": review.application_id,
            "author_name": review.author_name, "created_at": review.created_at.isoformat() + "Z",
            "note": review.note, "strengths": review.strengths, "verification": review.verification,
            "decision": review.decision, "rationale": review.rationale,"ratings":json.loads(review.ratings_json or "{}")}


def _review_application(application_id: int, db: Session):
    if not 0 < application_id <= 2147483647 or not db.get(Application, application_id):
        raise HTTPException(404, "Başvuru bulunamadı")


@app.get("/applications/{application_id}/reviews")
def list_reviews(application_id: int, before_id: int | None = Query(default=None, gt=0, le=2147483647),
                 limit: int = Query(default=20, ge=1, le=50),
                 _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    _review_application(application_id, db)
    query = db.query(RecruiterReview).filter(RecruiterReview.application_id == application_id)
    if before_id is not None:
        query = query.filter(RecruiterReview.id < before_id)
    rows = query.order_by(RecruiterReview.id.desc()).limit(limit + 1).all()
    return {"items": [_review_dict(row) for row in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@app.post("/applications/{application_id}/reviews", status_code=201)
def create_review(application_id: int, body: ReviewBody,
                  user: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    _review_application(application_id, db)
    author = db.query(User).filter(User.email == user["sub"]).one()
    fields = {key: getattr(body, key) for key in ("note", "strengths", "verification", "decision", "rationale")}
    fields["ratings_json"]=json.dumps({key:value.model_dump() for key,value in body.ratings.items()},sort_keys=True,ensure_ascii=False)
    def same_request(existing):
        if existing.application_id != application_id or existing.author_id != author.id or any(getattr(existing, key) != value for key, value in fields.items()):
            raise HTTPException(409, "Bu kayıt isteği farklı içerikle kullanılmış. Formu yenileyin.")
        return _review_dict(existing)
    existing = db.query(RecruiterReview).filter(RecruiterReview.request_id == str(body.request_id)).first()
    if existing:
        return same_request(existing)
    review = RecruiterReview(application_id=application_id, author_id=author.id, author_name=author.name,
                             request_id=str(body.request_id), **fields)
    db.add(review)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.query(RecruiterReview).filter(RecruiterReview.request_id == str(body.request_id)).first()
        if existing:
            return same_request(existing)
        raise HTTPException(409, "Kayıt tamamlanamadı. Bilgilerinizi kontrol edip yeniden deneyin.")
    db.refresh(review)
    return _review_dict(review)


@app.get("/applications/{application_id}/timeline")
def process_timeline(application_id: int, cursor: str | None = Query(default=None, max_length=512),
                     limit: int = Query(default=20, ge=1, le=50),
                     _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    _review_application(application_id, db)
    return timeline(db, application_id, cursor, limit)


@app.patch("/applications/{application_id}/stage")
def update_stage(
    application_id: int,
    body: StageBody,
    user: dict = Depends(require_recruiter),
    db: Session = Depends(get_db),
):
    _review_application(application_id, db)
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    record_transition(db, item, body.stage, body.reason, user, body.expected_stage, body.request_id)
    db.commit()
    db.refresh(item)
    return application_dict(item)


@app.post("/applications")
async def create_application(
    job_id: int = Form(...),
    job_version: int = Form(...,ge=1,le=2147483647),
    full_name: str = Form(...),
    email: str = Form(...),
    cv: UploadFile | None = File(default=None),
    cv_id: int | None = Form(default=None,ge=1,le=2147483647),
    cover_letter: str = Form(default="",max_length=6000),
    user: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="İlan bulunamadı")
    if email.strip().lower() != user["sub"]:
        raise HTTPException(403, "Yalnızca kendi hesabınızla başvuru yapabilirsiniz.")
    require_open(job,job_version)
    name = person_name(full_name)
    if len(name) < 3 or len(name) > 160 or len(email) > 180 or "@" not in email:
        raise HTTPException(status_code=422, detail="Ad ve geçerli bir e-posta gerekli")

    if (cv is None)==(cv_id is None):
        raise HTTPException(422,"Başvuru için tek bir CV dosyası veya kütüphane belgesi seçin.")
    if cv_id is not None:
        document=owned_cv(db,user,cv_id,with_content=True)
        filename,payload,text=document.filename,document.content,document_text(document)
    else:
        filename,payload,text=await parse_upload(cv)

    result = match_cv(text, job.description, json.loads(job.skills_json or "[]"))
    lock_open_job(db,job.id,job_version)
    safe_name = filename
    if not ON_VERCEL:
        stored = UPLOAD_DIR / f"{secrets.token_hex(24)}{Path(safe_name).suffix.lower()}"
        stored.write_bytes(payload)

    item = Application(
        job_id=job.id,
        job_snapshot_json=json.dumps(snapshot(job),ensure_ascii=False),
        candidate_user_id=user["user_id"],
        full_name=name,
        email=email.strip().lower(),
        cv_filename=safe_name,
        cv_content=payload,
        cover_letter=cover_letter.strip(),
        cv_text=text,
        sections_json=json.dumps(split_sections(text), ensure_ascii=False),
        score=result["score"],
        skill_score=result["skill_score"],
        semantic_score=result["semantic_score"],
        matched_json=json.dumps(result["matched_skills"], ensure_ascii=False),
        missing_json=json.dumps(result["missing_skills"], ensure_ascii=False),
        extra_json=json.dumps(result["extra_skills"], ensure_ascii=False),
        summary=result["summary"],
        stage="basvuru",
    )
    item.job = job
    db.add(item)
    db.commit()
    db.refresh(item)
    return application_dict(item)


@app.get("/stats")
def stats(_: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    groups=db.query(Application.stage,func.count(Application.id),func.sum(Application.score)).group_by(Application.stage).all()
    count=sum(number for _,number,_ in groups)
    average=round(sum(score or 0 for _,_,score in groups)/count,1) if count else 0
    jobs = db.query(Job).filter(Job.status=="published",or_(Job.application_deadline.is_(None),Job.application_deadline>=datetime.now(timezone(timedelta(hours=3))).date())).count()
    by_stage = {stage: 0 for stage in STAGES}
    by_stage.update({stage:number for stage,number,_ in groups})
    return {
        "jobs": jobs,
        "applications": count,
        "average_score": average,
        "advanced": by_stage["on_eleme"] + by_stage["sinav"] + by_stage["mulakat"] + by_stage["teklif"],
        "by_stage": by_stage,
    }


def _exam_or_404(exam_id: int, db: Session) -> Assessment:
    exam = (
        db.query(Assessment)
        .options(
            joinedload(Assessment.questions).joinedload(ExamQuestion.answer),
            joinedload(Assessment.application).joinedload(Application.job),
            joinedload(Assessment.job),
        )
        .filter(Assessment.id == exam_id)
        .first()
    )
    if not exam:
        raise HTTPException(status_code=404, detail="Sınav bulunamadı")
    return exam


@app.post("/applications/{application_id}/exam")
def create_exam(application_id: int, user: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item or not item.job:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    lock_active_application(db,item.id)
    db.refresh(item)
    existing = (
        db.query(Assessment)
        .options(joinedload(Assessment.questions), joinedload(Assessment.application).joinedload(Application.job))
        .filter(Assessment.application_id == item.id)
        .order_by(Assessment.id.desc())
        .first()
    )
    if existing:
        return exam_payload(existing, reveal=existing.status == "submitted")

    basis=application_basis(item)
    required = basis["skills"]
    missing = json.loads(item.missing_json or "[]")
    draft = generate_questions(basis["title"], basis["level"], required, missing)
    draft = [q for q in draft if q["kind"] != "code"]
    exam = Assessment(application_id=item.id, level=basis["level"], duration_seconds=480, status="ready")
    db.add(exam)
    db.flush()
    for index, question in enumerate(draft):
        options, key = pack_question(question)
        db.add(
            ExamQuestion(
                assessment_id=exam.id,
                position=index,
                kind=question["kind"],
                skill=question["skill"],
                prompt=question["prompt"],
                options_json=options,
                answer_key=key,
                points=question["points"],
            )
        )
    record_transition(db, item, "sinav", "Başvuruya mesleki değerlendirme atandı.", user, item.stage, uuid4())
    db.commit()
    return exam_payload(_exam_or_404(exam.id, db), reveal=False)


@app.post("/jobs/{job_id}/exam")
def start_self_exam(job_id: int, body: SelfExamBody, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="İlan bulunamadı")
    require_open(job)
    lock_open_job(db,job.id,job.version)
    if body.email.strip().lower() != user["sub"]:
        raise HTTPException(403, "Sınav yalnızca kendi hesabınız için oluşturulabilir.")
    name = body.full_name.strip()
    if len(name) < 3:
        raise HTTPException(status_code=422, detail="Ad soyad gerekli")
    required = json.loads(job.skills_json or "[]")
    draft = generate_questions(job.title, job.level, required, [], self_test=True)
    draft = [q for q in draft if q["kind"] != "code"]
    exam = Assessment(
        application_id=None,
        job_id=job.id,
        candidate_name=name,
        candidate_email=body.email.strip().lower(),
        self_test=1,
        level=job.level,
        duration_seconds=480,
        status="ready",
    )
    db.add(exam)
    db.flush()
    for index, question in enumerate(draft):
        options, key = pack_question(question)
        db.add(
            ExamQuestion(
                assessment_id=exam.id,
                position=index,
                kind=question["kind"],
                skill=question["skill"],
                prompt=question["prompt"],
                options_json=options,
                answer_key=key,
                points=question["points"],
            )
        )
    db.commit()
    return exam_payload(_exam_or_404(exam.id, db), reveal=False)


@app.get("/exams")
def exams_for_email(email: str, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    address = user["sub"]
    rows = (
        db.query(Assessment)
        .outerjoin(Application)
        .options(joinedload(Assessment.application).joinedload(Application.job), joinedload(Assessment.job))
        .filter(or_(Application.candidate_user_id == user["user_id"], and_(Assessment.application_id.is_(None), Assessment.candidate_email == address)))
        .order_by(Assessment.id.desc())
        .all()
    )
    payload = []
    for exam in rows:
        title = exam.job.title if exam.job else (application_basis(exam.application)["title"] if exam.application else "")
        payload.append(
            {
                "id": exam.id,
                "status": exam.status,
                "job_title": title,
                "score": exam.score if exam.status == "submitted" else None,
            }
        )
    return payload


@app.get("/exams/{exam_id}")
def get_exam(exam_id: int, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if user["role"] != "recruiter" and not owns_exam(exam,user):
        raise HTTPException(404, "Sınav bulunamadı")
    return exam_payload(exam, reveal=exam.status == "submitted")


@app.get("/exams/{exam_id}/review")
def review_exam(exam_id: int, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    return exam_payload(_exam_or_404(exam_id, db), reveal=True)


@app.post("/exams/{exam_id}/start")
def start_exam(exam_id: int, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if user["role"] != "recruiter" and not owns_exam(exam,user):
        raise HTTPException(404, "Sınav bulunamadı")
    if exam.application_id is not None:
        lock_active_application(db,exam.application_id)
        db.refresh(exam)
    if exam.status == "cancelled":
        raise HTTPException(409,"Başvuru geri çekildiği için değerlendirme iptal edildi.")
    if exam.status == "submitted":
        raise HTTPException(status_code=409, detail="Sınav zaten teslim edilmiş")
    if exam.status == "ready":
        exam.status = "started"
        exam.started_at = datetime.utcnow()
        db.commit()
    return exam_payload(_exam_or_404(exam_id, db), reveal=False)


@app.post("/exams/{exam_id}/tab")
def record_tab(exam_id: int, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if user["role"] != "recruiter" and not owns_exam(exam,user):
        raise HTTPException(404, "Sınav bulunamadı")
    if exam.application_id is not None:
        lock_active_application(db,exam.application_id)
        db.refresh(exam)
    if exam.status == "cancelled":
        raise HTTPException(409,"Başvuru geri çekildiği için değerlendirme iptal edildi.")
    if exam.status == "started":
        exam.tab_switches += 1
        db.commit()
    return {"tab_switches": exam.tab_switches}


@app.post("/exams/{exam_id}/submit")
def submit_exam(exam_id: int, body: SubmitBody, user: dict = Depends(current_user), db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if user["role"] != "recruiter" and not owns_exam(exam,user):
        raise HTTPException(404, "Sınav bulunamadı")
    if exam.application_id is not None:
        lock_active_application(db,exam.application_id)
        db.refresh(exam)
    if exam.status == "cancelled":
        raise HTTPException(409,"Başvuru geri çekildiği için değerlendirme iptal edildi.")
    if exam.status == "submitted":
        raise HTTPException(status_code=409, detail="Sınav zaten teslim edilmiş")
    if exam.status != "started" or not exam.started_at:
        raise HTTPException(status_code=409, detail="Sınav başlamadan teslim edilemez")

    if (datetime.utcnow() - exam.started_at).total_seconds() > exam.duration_seconds + 15:
        raise HTTPException(409, "Sınav teslim süresi doldu.")
    ids = [answer.question_id for answer in body.answers]
    if len(ids) != len(set(ids)) or set(ids) - {q.id for q in exam.questions}:
        raise HTTPException(422, "Geçersiz soru listesi.")
    if any(q.kind == "code" for q in exam.questions):
        raise HTTPException(409, "Bu değerlendirme yalıtılmış kod servisi gerektiriyor. İK ekibine başvurun.")
    earned = 0.0
    possible = 0
    for question in exam.questions:
        possible += question.points
        incoming = next((item.body for item in body.answers if item.question_id == question.id), "")
        score, feedback, similarity, flagged = grade(question, incoming, db)
        earned += score
        if question.answer:
            question.answer.body = incoming
            question.answer.score = score
            question.answer.feedback = feedback
            question.answer.similarity = similarity
            question.answer.flagged = flagged
        else:
            db.add(
                ExamAnswer(
                    question_id=question.id,
                    body=incoming,
                    score=score,
                    feedback=feedback,
                    similarity=similarity,
                    flagged=flagged,
                )
            )
    penalty = min(10, max(0, exam.tab_switches - 1) * 2)
    elapsed = (datetime.utcnow() - exam.started_at).total_seconds()
    exam.overtime = int(elapsed > exam.duration_seconds + 15)
    ratio = ((max(0.0, earned - penalty)) / possible) if possible else 0
    exam.score = round(ratio * 100, 1)
    exam.status = "submitted"
    exam.submitted_at = datetime.utcnow()
    assessment_submitted(db,exam,user["user_id"])
    db.commit()
    return exam_payload(_exam_or_404(exam_id, db), reveal=True)
