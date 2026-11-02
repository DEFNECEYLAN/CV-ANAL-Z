import json
from datetime import datetime, timedelta
from pathlib import Path

import jwt
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from .cv_parser import extract_text, split_sections
from .database import SAMPLE_DIR, UPLOAD_DIR, Base, engine, get_db, migrate_assessments
from .exam_gen import generate_questions, pack_question
from .exam_grade import grade
from .gap import build_gap
from .matcher import match_cv
from .models import Application, Assessment, ExamAnswer, ExamQuestion, Job, User
from .seed import hash_password, seed

SECRET = "irmap-bitirme-1-dev-secret"
STAGES = ("basvuru", "on_eleme", "sinav", "mulakat", "teklif", "elendi")

app = FastAPI(title="CvDoJo", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/samples", StaticFiles(directory=SAMPLE_DIR), name="samples")


class LoginBody(BaseModel):
    email: str
    password: str


class JobBody(BaseModel):
    title: str
    department: str
    level: str
    location: str = "İstanbul / Hibrit"
    description: str
    skills: list[str]


class StageBody(BaseModel):
    stage: str


class AnswerIn(BaseModel):
    question_id: int
    body: str


class SubmitBody(BaseModel):
    answers: list[AnswerIn]


class SelfExamBody(BaseModel):
    full_name: str
    email: str = ""


def _user_from_header(authorization: str | None) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Giriş gerekli")
    token = authorization.split(" ", 1)[1].strip()
    try:
        return jwt.decode(token, SECRET, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Oturum geçersiz") from exc


def require_recruiter(authorization: str | None = Header(default=None)) -> dict:
    payload = _user_from_header(authorization)
    if payload.get("role") != "recruiter":
        raise HTTPException(status_code=403, detail="Bu işlem İK paneline özel")
    return payload


def job_dict(job: Job, application_count: int | None = None) -> dict:
    data = {
        "id": job.id,
        "title": job.title,
        "department": job.department,
        "level": job.level,
        "location": job.location,
        "description": job.description,
        "skills": json.loads(job.skills_json or "[]"),
        "created_at": job.created_at.isoformat(),
    }
    if application_count is not None:
        data["application_count"] = application_count
    return data


def application_dict(item: Application) -> dict:
    required = json.loads(item.job.skills_json or "[]") if item.job else []
    level = item.job.level if item.job else "Junior"
    submitted = [exam for exam in item.assessments if exam.status == "submitted"]
    latest = item.assessments[-1] if item.assessments else None
    exam_score = submitted[-1].score if submitted else None
    composite = round(item.score * 0.6 + exam_score * 0.4, 1) if exam_score is not None else None
    return {
        "id": item.id,
        "job_id": item.job_id,
        "job_title": item.job.title if item.job else "",
        "full_name": item.full_name,
        "email": item.email,
        "cv_filename": item.cv_filename,
        "cv_text": item.cv_text,
        "sections": json.loads(item.sections_json or "{}"),
        "score": item.score,
        "skill_score": item.skill_score,
        "semantic_score": item.semantic_score,
        "matched_skills": json.loads(item.matched_json or "[]"),
        "missing_skills": json.loads(item.missing_json or "[]"),
        "extra_skills": json.loads(item.extra_json or "[]"),
        "summary": item.summary,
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
        "job_title": exam.job.title if exam.job else (exam.application.job.title if exam.application and exam.application.job else ""),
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


@app.on_event("startup")
def on_startup() -> None:
    Base.metadata.create_all(bind=engine)
    migrate_assessments()
    session = get_db()
    db = next(session)
    try:
        seed(db)
    finally:
        session.close()


@app.get("/health")
def health():
    return {"status": "ok", "service": "irmap"}


@app.post("/auth/login")
def login(body: LoginBody, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower().strip()).first()
    if not user or user.password_hash != hash_password(body.password):
        raise HTTPException(status_code=401, detail="E-posta veya şifre hatalı")
    token = jwt.encode({"sub": user.email, "role": user.role, "name": user.name}, SECRET, algorithm="HS256")
    return {"token": token, "role": user.role, "name": user.name, "email": user.email}


@app.get("/jobs")
def list_jobs(db: Session = Depends(get_db)):
    jobs = db.query(Job).order_by(Job.id.asc()).all()
    return [job_dict(job, len(job.applications)) for job in jobs]


@app.post("/jobs")
def create_job(body: JobBody, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    skills = [item.strip() for item in body.skills if item.strip()]
    if len(body.title.strip()) < 3 or len(body.description.strip()) < 20 or not skills:
        raise HTTPException(status_code=422, detail="Başlık, açıklama ve en az bir yetkinlik gerekli")
    job = Job(
        title=body.title.strip(),
        department=body.department.strip() or "Genel",
        level=body.level.strip() or "Junior",
        location=body.location.strip() or "Belirtilmedi",
        description=body.description.strip(),
        skills_json=json.dumps(skills, ensure_ascii=False),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job_dict(job, 0)


@app.get("/applications")
def list_applications(_: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    rows = (
        db.query(Application)
        .options(joinedload(Application.job))
        .order_by(Application.score.desc(), Application.id.desc())
        .all()
    )
    return [application_dict(item) for item in rows]


@app.get("/applications/{application_id}")
def get_application(application_id: int, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    return application_dict(item)


@app.patch("/applications/{application_id}/stage")
def update_stage(
    application_id: int,
    body: StageBody,
    _: dict = Depends(require_recruiter),
    db: Session = Depends(get_db),
):
    if body.stage not in STAGES:
        raise HTTPException(status_code=422, detail="Geçersiz aşama")
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    item.stage = body.stage
    db.commit()
    db.refresh(item)
    return application_dict(item)


@app.post("/applications")
async def create_application(
    job_id: int = Form(...),
    full_name: str = Form(...),
    email: str = Form(...),
    cv: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="İlan bulunamadı")
    name = full_name.strip()
    if len(name) < 3 or "@" not in email:
        raise HTTPException(status_code=422, detail="Ad ve geçerli bir e-posta gerekli")

    payload = await cv.read()
    if len(payload) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CV dosyası 5 MB sınırını aşıyor")
    try:
        text = extract_text(cv.filename or "cv.pdf", payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    result = match_cv(text, job.description, json.loads(job.skills_json or "[]"))
    safe_name = Path(cv.filename or "cv.pdf").name.replace("..", "")
    stored = UPLOAD_DIR / f"{job.id}_{email.split('@')[0]}_{safe_name}"
    stored.write_bytes(payload)

    item = Application(
        job_id=job.id,
        full_name=name,
        email=email.strip().lower(),
        cv_filename=safe_name,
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
    applications = db.query(Application).all()
    jobs = db.query(Job).count()
    scores = [item.score for item in applications]
    average = round(sum(scores) / len(scores), 1) if scores else 0
    by_stage = {stage: 0 for stage in STAGES}
    for item in applications:
        by_stage[item.stage] = by_stage.get(item.stage, 0) + 1
    return {
        "jobs": jobs,
        "applications": len(applications),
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
def create_exam(application_id: int, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    item = db.query(Application).options(joinedload(Application.job)).filter(Application.id == application_id).first()
    if not item or not item.job:
        raise HTTPException(status_code=404, detail="Başvuru bulunamadı")
    existing = (
        db.query(Assessment)
        .options(joinedload(Assessment.questions), joinedload(Assessment.application).joinedload(Application.job))
        .filter(Assessment.application_id == item.id)
        .order_by(Assessment.id.desc())
        .first()
    )
    if existing:
        return exam_payload(existing, reveal=existing.status == "submitted")

    required = json.loads(item.job.skills_json or "[]")
    missing = json.loads(item.missing_json or "[]")
    draft = generate_questions(item.job.title, item.job.level, required, missing)
    exam = Assessment(application_id=item.id, level=item.job.level, duration_seconds=480, status="ready")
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
    item.stage = "sinav"
    db.commit()
    return exam_payload(_exam_or_404(exam.id, db), reveal=False)


@app.post("/jobs/{job_id}/exam")
def start_self_exam(job_id: int, body: SelfExamBody, db: Session = Depends(get_db)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="İlan bulunamadı")
    name = body.full_name.strip()
    if len(name) < 3:
        raise HTTPException(status_code=422, detail="Ad soyad gerekli")
    required = json.loads(job.skills_json or "[]")
    draft = generate_questions(job.title, job.level, required, [], self_test=True)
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
def exams_for_email(email: str, db: Session = Depends(get_db)):
    address = email.strip().lower()
    rows = (
        db.query(Assessment)
        .outerjoin(Application)
        .options(joinedload(Assessment.application).joinedload(Application.job), joinedload(Assessment.job))
        .filter(or_(Application.email == address, Assessment.candidate_email == address))
        .order_by(Assessment.id.desc())
        .all()
    )
    payload = []
    for exam in rows:
        title = exam.job.title if exam.job else (exam.application.job.title if exam.application and exam.application.job else "")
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
def get_exam(exam_id: int, db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    return exam_payload(exam, reveal=exam.status == "submitted")


@app.get("/exams/{exam_id}/review")
def review_exam(exam_id: int, _: dict = Depends(require_recruiter), db: Session = Depends(get_db)):
    return exam_payload(_exam_or_404(exam_id, db), reveal=True)


@app.post("/exams/{exam_id}/start")
def start_exam(exam_id: int, db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if exam.status == "submitted":
        raise HTTPException(status_code=409, detail="Sınav zaten teslim edilmiş")
    if exam.status == "ready":
        exam.status = "started"
        exam.started_at = datetime.utcnow()
        db.commit()
    return exam_payload(_exam_or_404(exam_id, db), reveal=False)


@app.post("/exams/{exam_id}/tab")
def record_tab(exam_id: int, db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if exam.status == "started":
        exam.tab_switches += 1
        db.commit()
    return {"tab_switches": exam.tab_switches}


@app.post("/exams/{exam_id}/submit")
def submit_exam(exam_id: int, body: SubmitBody, db: Session = Depends(get_db)):
    exam = _exam_or_404(exam_id, db)
    if exam.status == "submitted":
        raise HTTPException(status_code=409, detail="Sınav zaten teslim edilmiş")
    if exam.status != "started" or not exam.started_at:
        raise HTTPException(status_code=409, detail="Sınav başlamadan teslim edilemez")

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
    db.commit()
    return exam_payload(_exam_or_404(exam_id, db), reveal=True)
