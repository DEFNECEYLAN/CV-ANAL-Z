from fastapi import APIRouter,Depends,Response
from sqlalchemy.orm import Session
from .database import get_db
from .security import current_user
from .interviews import get_interview
from .job_workflow import application_basis

router=APIRouter()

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

