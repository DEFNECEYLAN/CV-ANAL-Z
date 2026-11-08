import base64
import json
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import select, union_all, literal, and_, or_

from .notification_events import stage_changed
from .models import Application, User, StageTransition, RecruiterReview


def record_transition(db, item, stage, reason, user, expected_stage, request_id):
    author = db.query(User).filter(User.email == user["sub"]).one()
    existing = db.query(StageTransition).filter(StageTransition.request_id == str(request_id)).first()
    if existing:
        if (existing.application_id, existing.author_id, existing.from_stage, existing.to_stage, existing.reason) != (item.id, author.id, expected_stage, stage, reason):
            raise HTTPException(409, "Bu işlem anahtarı farklı bir değişiklik için kullanılmış.")
        db.refresh(item)
        return
    if item.stage == "geri_cekildi":
        raise HTTPException(409,"Geri çekilen başvuru yeniden aktif bir aşamaya taşınamaz.")
    if item.stage != expected_stage:
        raise HTTPException(409, "Başvurunun aşaması başka bir işlemle değişmiş. Sayfayı yenileyip tekrar deneyin.")
    if item.stage == stage:
        return
    # The stage and its history are committed in one transaction. A conditional
    # update rejects stale screens instead of overwriting another recruiter's move.
    count = db.query(Application).filter(Application.id == item.id, Application.stage == expected_stage).update({"stage": stage}, synchronize_session=False)
    if count != 1:
        db.rollback()
        raise HTTPException(409, "Başvurunun aşaması değişmiş. Sayfayı yenileyip tekrar deneyin.")
    db.add(StageTransition(application_id=item.id, author_id=author.id, author_name=author.name,
                           from_stage=expected_stage, to_stage=stage, reason=reason, request_id=str(request_id)))
    stage_changed(db,item,stage,request_id,author.id)


def timeline(db, application_id, cursor, limit):
    # Existing reviews are read directly, so old notes enter the timeline without
    # rewriting data or inventing stage changes for older applications.
    stage = select(StageTransition.id.label("event_id"),literal("stage").label("kind"),StageTransition.created_at,
                   StageTransition.author_name,StageTransition.from_stage,StageTransition.to_stage,StageTransition.reason,
                   literal("").label("decision"),literal("").label("note"),literal("").label("strengths"),literal("").label("verification"),literal("").label("rationale")).where(StageTransition.application_id == application_id)
    review = select(RecruiterReview.id.label("event_id"),literal("review").label("kind"),RecruiterReview.created_at,
                    RecruiterReview.author_name,literal(""),literal(""),literal(""),RecruiterReview.decision,
                    RecruiterReview.note,RecruiterReview.strengths,RecruiterReview.verification,RecruiterReview.rationale).where(RecruiterReview.application_id == application_id)
    initial = select(literal(0).label("event_id"),literal("application").label("kind"),Application.created_at,
                     literal("Sistem kaydı"),literal(""),literal(""),literal("Başvuru kaydı oluşturuldu."),literal(""),literal(""),literal(""),literal(""),literal("")).where(Application.id == application_id)
    events = union_all(stage, review, initial).subquery()
    query = select(events)
    if cursor:
        try:
            value = json.loads(base64.urlsafe_b64decode(cursor.encode()).decode())
            if value["application_id"] != application_id or value["kind"] not in {"stage", "review", "application"} or type(value["id"]) is not int or value["id"] < 0:
                raise ValueError()
            timestamp = datetime.fromisoformat(value["time"])
            if timestamp.tzinfo is not None:
                raise ValueError()
        except (ValueError, KeyError, TypeError, UnicodeError):
            raise HTTPException(422, "Geçmiş sayfalama bilgisi geçersiz.")
        query = query.where(or_(events.c.created_at < timestamp,
            and_(events.c.created_at == timestamp, events.c.kind < value["kind"]),
            and_(events.c.created_at == timestamp, events.c.kind == value["kind"], events.c.event_id < value["id"])))
    rows = db.execute(query.order_by(events.c.created_at.desc(), events.c.kind.desc(), events.c.event_id.desc()).limit(limit + 1)).mappings().all()
    items = [{**dict(row), "created_at": row["created_at"].isoformat() + "Z"} for row in rows[:limit]]
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        next_cursor = base64.urlsafe_b64encode(json.dumps({"application_id":application_id,"time":last["created_at"].isoformat(),"kind":last["kind"],"id":last["event_id"]}).encode()).decode()
    return {"items":items,"next_cursor":next_cursor}
