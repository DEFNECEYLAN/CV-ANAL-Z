from .locations import job_location
import json
from datetime import datetime,date,timezone,timedelta
from sqlalchemy import inspect, text,or_
from sqlalchemy.orm import Session
from fastapi import HTTPException
from .models import Job, Application, JobRevision, User

FIELDS = ("title", "department", "level", "location", "description", "skills", "status","preferred_skills","work_mode","employment_type","application_deadline")

def job_state(job):
    return {"id": job.id, "version": job.version, "title": job.title, "department": job.department,
            "level": job.level, "location": job_location(job.location,job.work_mode), "description": job.description,
            "skills": json.loads(job.skills_json or "[]"), "status": job.status,
            "preferred_skills":json.loads(job.preferred_skills_json or "[]"),"work_mode":job.work_mode,"employment_type":job.employment_type,
            "application_deadline":job.application_deadline.isoformat() if job.application_deadline else None}

def snapshot(job, source="submission"):
    return {**job_state(job), "source": source, "captured_at": datetime.utcnow().isoformat()+"Z"}

def application_basis(item):
    if item.job_snapshot_json:
        return json.loads(item.job_snapshot_json)
    return snapshot(item.job, "unavailable") if item.job else {"title":"", "description":"", "skills":[], "level":"Junior", "version":None, "source":"unavailable"}

def migrate_job_workflow(engine):
    from .feature_migrations import migrate_feature_fields
    migrate_feature_fields(engine)
    inspector=inspect(engine)
    if "jobs" not in inspector.get_table_names():
        return
    cols={c["name"] for c in inspector.get_columns("jobs")}
    app_cols={c["name"] for c in inspector.get_columns("applications")}
    with engine.begin() as connection:
        if engine.dialect.name=="sqlite" and not connection.connection.driver_connection.in_transaction:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        if "status" not in cols:
            connection.execute(text("ALTER TABLE jobs ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'draft'"))
            # Existing visible vacancies remain visible; all new jobs default to draft.
            connection.execute(text("UPDATE jobs SET status='published'"))
        if "version" not in cols:
            connection.execute(text("ALTER TABLE jobs ADD COLUMN version INTEGER NOT NULL DEFAULT 1"))
        if "updated_at" not in cols:
            timestamp_type="TIMESTAMP" if engine.dialect.name=="postgresql" else "DATETIME"
            connection.execute(text(f"ALTER TABLE jobs ADD COLUMN updated_at {timestamp_type}"))
            connection.execute(text("UPDATE jobs SET updated_at=created_at"))
        if "job_snapshot_json" not in app_cols:
            connection.execute(text("ALTER TABLE applications ADD COLUMN job_snapshot_json TEXT NOT NULL DEFAULT ''"))
    with Session(engine) as db:
        for job in db.query(Job).all():
            if not db.query(JobRevision).filter(JobRevision.job_id==job.id).first():
                db.add(JobRevision(job_id=job.id,version=job.version,author_name="Sistem geçişi",action="baseline",
                    reason="İlan yönetimi devreye alındığındaki kayıt. Önceki değişiklik geçmişi bilinmiyor.",before_json="{}",after_json=json.dumps(job_state(job),ensure_ascii=False),request_id=f"baseline-{job.id}-{job.version}"))
        for item in db.query(Application).filter(Application.job_snapshot_json=="").all():
            if item.job:
                item.job_snapshot_json=json.dumps(snapshot(item.job,"legacy"),ensure_ascii=False)
        db.commit()

def get_job(db,job_id):
    job=db.get(Job,job_id) if 0<job_id<=2147483647 else None
    if not job:
        raise HTTPException(404,"İlan bulunamadı")
    return job

def require_open(job,version=None):
    if job.status!="published":
        raise HTTPException(409,"Bu ilan yeni başvuruya açık değil. Yayındaki pozisyonları yeniden inceleyin.")
    if job.application_deadline and job.application_deadline<datetime.now(timezone(timedelta(hours=3))).date():raise HTTPException(409,"İlanın son başvuru tarihi geçti.")
    if version is not None and job.version!=version:
        raise HTTPException(409,"İlan koşulları güncellendi. Pozisyonları yenileyip güncel ilanla başvurun.")

def lock_open_job(db,job_id,version):
    # Serialize acceptance with closing/editing; recheck after file processing.
    count=db.query(Job).filter(Job.id==job_id,Job.status=="published",Job.version==version,or_(Job.application_deadline.is_(None),Job.application_deadline>=datetime.now(timezone(timedelta(hours=3))).date())).update({"updated_at":Job.updated_at},synchronize_session=False)
    if count!=1:
        db.rollback()
        raise HTTPException(409,"İlan kapatılmış veya güncellenmiş. Pozisyonları yenileyip tekrar deneyin.")

def save_revision(db,job,before,after,user,reason,request_id,action):
    author=db.query(User).filter(User.email==user["sub"]).one()
    db.add(JobRevision(job_id=job.id,version=after["version"],author_id=author.id,author_name=author.name,
        action=action,reason=reason,before_json=json.dumps(before,ensure_ascii=False),after_json=json.dumps(after,ensure_ascii=False),request_id=str(request_id)))

def repeated_revision(db,request_id,user,expected,reason,job_id=None,expected_version=None):
    existing=db.query(JobRevision).filter(JobRevision.request_id==str(request_id)).first()
    if not existing:
        return None
    author=db.query(User).filter(User.email==user["sub"]).one()
    saved=json.loads(existing.after_json)
    if (job_id is None and existing.action!="created") or existing.author_id!=author.id or (job_id is not None and existing.job_id!=job_id) or existing.reason!=reason or any(saved.get(key)!=expected.get(key) for key in FIELDS) or (expected_version is not None and existing.version!=expected_version+1):
        raise HTTPException(409,"Bu işlem anahtarı farklı içerikle kullanılmış. Sayfayı yenileyin.")
    return get_job(db,existing.job_id)

def edit_job(db,job,body,user):
    before=job_state(job)
    after={key:getattr(body,key) for key in FIELDS}
    for key in ("preferred_skills","work_mode","employment_type","application_deadline"):
        if key not in body.model_fields_set:after[key]=before[key]
    if isinstance(after["application_deadline"],date):after["application_deadline"]=after["application_deadline"].isoformat()
    if body.status=="published" and after["application_deadline"] and date.fromisoformat(after["application_deadline"])<datetime.now(timezone(timedelta(hours=3))).date():raise HTTPException(422,"Yayımlanan ilanın son başvuru tarihi geçmiş olamaz.")
    repeated=repeated_revision(db,body.request_id,user,after,body.reason,job.id,body.expected_version)
    if repeated:
        return repeated
    if job.version!=body.expected_version:
        raise HTTPException(409,"İlan başka bir işlemle güncellenmiş. Sayfayı yenileyip değişikliklerinizi güncel sürüme uygulayın.")
    allowed={"draft":{"draft","published"},"published":{"published","closed"},"closed":{"closed","published"}}
    if body.status not in allowed.get(job.status,set()):
        raise HTTPException(422,"Bu ilan durumu geçişine izin verilmiyor.")
    if body.status=="published" and (len(body.description)<20 or not body.skills):
        raise HTTPException(422,"Yayımlamak için en az 20 karakterlik açıklama ve bir yetkinlik gerekli.")
    before=job_state(job)
    if all(before[key]==after[key] for key in FIELDS):
        return job
    # Legacy/directly imported applications get an explicitly labelled capture,
    # never a fabricated claim about their original requirements.
    for item in db.query(Application).filter(Application.job_id==job.id,Application.job_snapshot_json=="").all():
        item.job_snapshot_json=json.dumps(snapshot(job,"legacy"),ensure_ascii=False)
    values={key:after[key] for key in FIELDS if key not in {"skills","preferred_skills"}}
    if values.get("application_deadline"):values["application_deadline"]=date.fromisoformat(values["application_deadline"])
    values["preferred_skills_json"]=json.dumps(after["preferred_skills"],ensure_ascii=False)
    values.update(skills_json=json.dumps(body.skills,ensure_ascii=False),version=job.version+1,updated_at=datetime.utcnow())
    if db.query(Job).filter(Job.id==job.id,Job.version==body.expected_version).update(values,synchronize_session=False)!=1:
        db.rollback()
        raise HTTPException(409,"İlan güncellendi. Sayfayı yenileyip tekrar deneyin.")
    db.flush();db.refresh(job)
    save_revision(db,job,before,job_state(job),user,body.reason,body.request_id,"status" if before["status"]!=after["status"] else "updated")
    db.commit();db.refresh(job)
    return job
