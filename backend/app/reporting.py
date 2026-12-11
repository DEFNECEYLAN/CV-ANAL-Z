import statistics
from collections import Counter,defaultdict
from types import SimpleNamespace
from datetime import date,datetime,time,timedelta
from fastapi import APIRouter,Depends,HTTPException,Query,Response
from sqlalchemy.orm import Session,load_only
from .database import get_db
from .models import Application,Job,StageTransition,ApplicationWithdrawal
from .security import current_user
from .interviews import get_interview
from .job_workflow import application_basis

router=APIRouter();STAGES=("basvuru","on_eleme","sinav","mulakat","teklif","elendi","geri_cekildi")

def recruiter(user=Depends(current_user)):
    if user["role"]!="recruiter":raise HTTPException(403,"Bu alan İK kullanıcılarına özeldir.")
    return user

def ics_text(value):return str(value or "").replace("\\","\\\\").replace("\r\n","\n").replace("\r","\n").replace("\n","\\n").replace(";","\\;").replace(",","\\,")

def fold(line):
    result=[];current="";length=0
    for char in line:
        size=len(char.encode("utf-8"))
        if length+size>73:result.append(current);current=" ";length=1
        current+=char;length+=size
    result.append(current);return "\r\n".join(result)

@router.get("/applications/{application_id}/interviews/{interview_id}/calendar")
def calendar(application_id:int,interview_id:int,user=Depends(current_user),db:Session=Depends(get_db)):
    item=get_interview(db,user,application_id,interview_id)
    description="\n".join(filter(None,[item.instructions,item.location,item.meeting_url]))
    lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//CvDoJo//Interview Calendar//TR","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT",f"UID:interview-{item.id}@cvdojo",f"SEQUENCE:{item.version}",f"DTSTAMP:{item.updated_at.strftime('%Y%m%dT%H%M%SZ')}",f"DTSTART:{item.starts_at.strftime('%Y%m%dT%H%M%SZ')}",f"DTEND:{item.ends_at.strftime('%Y%m%dT%H%M%SZ')}",f"SUMMARY:{ics_text(application_basis(item.application)['title']+' · '+item.title)}",f"DESCRIPTION:{ics_text(description)}",f"LOCATION:{ics_text(item.location)}",f"STATUS:{'CANCELLED' if item.status=='cancelled' else 'CONFIRMED'}","END:VEVENT","END:VCALENDAR"]
    return Response("\r\n".join(fold(line) for line in lines)+"\r\n",media_type="text/calendar; charset=utf-8",headers={"Content-Disposition":f'attachment; filename="gorusme-{item.id}.ics"',"Cache-Control":"no-store"})

@router.get("/recruiter/reports")
def reports(start:date|None=None,end:date|None=None,job_id:int|None=Query(default=None,ge=1,le=2147483647),_=Depends(recruiter),db:Session=Depends(get_db)):
    if start and end and start>end:raise HTTPException(422,"Başlangıç tarihi bitişten sonra olamaz.")
    if start and start.year<=1:raise HTTPException(422,"Başlangıç tarihi geçerli aralıkta olmalı.")
    if end and end.year>=9999:raise HTTPException(422,"Bitiş tarihi geçerli aralıkta olmalı.")
    query=db.query(Application).options(load_only(Application.id,Application.job_id,Application.stage,Application.created_at,Application.score,Application.job_snapshot_json))
    # Dates describe the application cohort, in Türkiye local time.
    if start:query=query.filter(Application.created_at>=datetime.combine(start,time.min)-timedelta(hours=3))
    if end:query=query.filter(Application.created_at<datetime.combine(end+timedelta(days=1),time.min)-timedelta(hours=3))
    if job_id:query=query.filter(Application.job_id==job_id)
    rows=query.order_by(Application.id).all();ids=[row.id for row in rows]
    events=defaultdict(list)
    if ids:
        for event in db.query(StageTransition).filter(StageTransition.application_id.in_(ids)).order_by(StageTransition.created_at,StageTransition.id):events[event.application_id].append(event)
        for withdrawal in db.query(ApplicationWithdrawal).filter(ApplicationWithdrawal.application_id.in_(ids)):
            events[withdrawal.application_id].append(SimpleNamespace(id=withdrawal.id,created_at=withdrawal.created_at,from_stage=withdrawal.from_stage,to_stage="geri_cekildi"))
        for values in events.values():values.sort(key=lambda item:(item.created_at,item.id))
    completed=defaultdict(list);waiting=defaultdict(list);now=datetime.utcnow()
    by_stage=Counter(row.stage for row in rows);by_job=defaultdict(list)
    for row in rows:
        by_job[row.job_id].append(row);entered=row.created_at if row.stage=="basvuru" or events[row.id] and events[row.id][0].from_stage=="basvuru" else None
        for event in events[row.id]:
            if entered and event.created_at>=entered:completed[event.from_stage].append((event.created_at-entered).total_seconds()/86400)
            entered=event.created_at
        if entered and row.stage not in {"teklif","elendi","geri_cekildi"}:waiting[row.stage].append(max(0,(now-entered).total_seconds()/86400))
    stages=[{"stage":stage,"count":by_stage[stage],"average_current_wait_days":round(statistics.mean(waiting[stage]),2) if waiting[stage] else None,"measured_wait_count":len(waiting[stage]),"average_completed_days":round(statistics.mean(completed[stage]),2) if completed[stage] else None,"completed_transitions":len(completed[stage])} for stage in STAGES]
    jobs=[]
    for jid,items in by_job.items():
        job=db.get(Job,jid);counts=Counter(row.stage for row in items)
        jobs.append({"job_id":jid,"title":job.title if job else application_basis(items[0])["title"],"applications":len(items),"active":sum(counts[s] for s in ("basvuru","on_eleme","sinav","mulakat")),"interviews":counts["mulakat"],"average_cv_score":round(statistics.mean(row.score for row in items),1),"offers":counts["teklif"],"rejected":counts["elendi"],"withdrawn":counts["geri_cekildi"]})
    return {"generated_at":now.isoformat()+"Z","total_applications":len(rows),"stages":stages,"jobs":sorted(jobs,key=lambda item:(-item["applications"],item["job_id"])),"outcomes":{"offers":by_stage["teklif"],"rejected":by_stage["elendi"],"withdrawn":by_stage["geri_cekildi"]},"start":start.isoformat() if start else None,"end":end.isoformat() if end else None}
