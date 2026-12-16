"""Password updates and one-use, expiring email actions; never return secrets."""
import hashlib,os,secrets,smtplib,ssl,logging
from datetime import datetime,timedelta
from email.message import EmailMessage
from urllib.parse import urlparse
from fastapi import APIRouter,BackgroundTasks,Depends,HTTPException,Response
from pydantic import BaseModel,ConfigDict,EmailStr,Field,field_validator
from sqlalchemy.orm import Session
from .database import get_db
from .models import User,AuthSession,AccountAction
from .security import current_user,hash_password,verify_password,COOKIE,PRODUCTION

from .password_policy import validate_new_password

router=APIRouter();logger=logging.getLogger(__name__)
GENERIC="Bilgiler uygunsa bağlantı kayıtlı e-posta adresinize gönderilecektir."

class PasswordBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    current_password:str=Field(min_length=1,max_length=128)
    new_password:str=Field(min_length=12,max_length=128)
    _password_policy=field_validator("new_password")(validate_new_password)

class EmailBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    email:EmailStr

class TokenBody(BaseModel):
    model_config=ConfigDict(extra="forbid")
    token:str=Field(min_length=32,max_length=200)

class ResetBody(TokenBody):
    new_password:str=Field(min_length=12,max_length=128)
    _password_policy=field_validator("new_password")(validate_new_password)

def mail_ready():
    base=os.getenv("PUBLIC_APP_URL","");parsed=urlparse(base)
    try:port=int(os.getenv("SMTP_PORT","587"))
    except ValueError:return False
    if not 1<=port<=65535 or os.getenv("SMTP_SECURITY","starttls") not in {"starttls","ssl"}:return False
    if os.getenv("SMTP_USERNAME") and not os.getenv("SMTP_PASSWORD"):return False
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_FROM") and parsed.hostname and not parsed.username and not parsed.password and not parsed.query and not parsed.fragment and (parsed.scheme=="https" or not PRODUCTION and parsed.scheme=="http" and parsed.hostname in {"localhost","127.0.0.1"}))

def send_mail(address,subject,body):
    message=EmailMessage();message["From"]=os.environ["SMTP_FROM"];message["To"]=address;message["Subject"]=subject;message.set_content(body)
    context=ssl.create_default_context();host=os.environ["SMTP_HOST"];port=int(os.getenv("SMTP_PORT","587"));mode=os.getenv("SMTP_SECURITY","starttls")
    if mode not in {"starttls","ssl"}:raise RuntimeError("SMTP TLS is required")
    factory=smtplib.SMTP_SSL if mode=="ssl" else smtplib.SMTP
    options={"context":context} if mode=="ssl" else {}
    with factory(host,port,timeout=15,**options) as server:
        if mode=="starttls":server.starttls(context=context)
        if os.getenv("SMTP_USERNAME"):server.login(os.environ["SMTP_USERNAME"],os.environ["SMTP_PASSWORD"])
        server.send_message(message)

def deliver(address,subject,body):
    try:send_mail(address,subject,body)
    except Exception:logger.error("Account notification could not be delivered; inspect mail service configuration.")

def revoke(db,user):
    db.query(AuthSession).filter(AuthSession.email==user.email).delete(synchronize_session=False)
    db.query(AccountAction).filter(AccountAction.user_id==user.id,AccountAction.consumed_at.is_(None)).update({"consumed_at":datetime.utcnow()},synchronize_session=False)

def clear_cookie(response):response.delete_cookie(COOKIE,path="/",secure=PRODUCTION,httponly=True,samesite="strict")

@router.get("/account")
def account(user=Depends(current_user),db:Session=Depends(get_db)):
    row=db.get(User,user["user_id"])
    return {"name":row.name,"email":row.email,"email_verified":row.email_verified_at is not None,"email_service_ready":mail_ready()}

@router.get("/auth/email-service")
def email_service():return {"available":mail_ready()}

@router.post("/account/password")
def change_password(body:PasswordBody,response:Response,user=Depends(current_user),db:Session=Depends(get_db)):
    row=db.get(User,user["user_id"]);old=row.password_hash
    if not verify_password(body.current_password,old):raise HTTPException(400,"Mevcut şifre doğru değil.")
    if verify_password(body.new_password,old):raise HTTPException(422,"Yeni şifre mevcut şifreden farklı olmalı.")
    if db.query(User).filter(User.id==row.id,User.password_hash==old).update({"password_hash":hash_password(body.new_password)},synchronize_session=False)!=1:
        db.rollback();raise HTTPException(409,"Hesap değişmiş. Yeniden giriş yapın.")
    revoke(db,row);db.commit();clear_cookie(response)
    return {"ok":True}

def request_action(db,row,purpose,tasks):
    token=secrets.token_urlsafe(48);now=datetime.utcnow()
    if row and not (purpose=="verify" and row.email_verified_at):
        recent=db.query(AccountAction).filter(AccountAction.user_id==row.id,AccountAction.purpose==purpose,AccountAction.created_at>now-timedelta(minutes=15)).count()
        if recent>=3:return
        db.query(AccountAction).filter(AccountAction.user_id==row.id,AccountAction.purpose==purpose,AccountAction.consumed_at.is_(None)).update({"consumed_at":now},synchronize_session=False)
        db.add(AccountAction(token_hash=hashlib.sha256(token.encode()).hexdigest(),user_id=row.id,purpose=purpose,password_fingerprint=hashlib.sha256(row.password_hash.encode()).hexdigest(),expires_at=now+timedelta(minutes=30 if purpose=="reset" else 60)))
        db.commit()
        link=os.environ["PUBLIC_APP_URL"].rstrip("/")+f"/hesap-islemi?islem={purpose}#token={token}"
        tasks.add_task(deliver,row.email,"CvDoJo · "+("Şifre sıfırlama" if purpose=="reset" else "E-posta doğrulama"),f"Bağlantıyı açarak işlemi tamamlayabilirsiniz:\n\n{link}\n\nBağlantı tek kullanımlıktır. Bu işlemi siz istemediyseniz bağlantıyı kullanmayın.")

def require_mail():
    if not mail_ready():raise HTTPException(503,"E-posta gönderimi henüz yapılandırılmadı. Kurum yöneticinizle iletişime geçin.")

@router.post("/auth/password/forgot")
def forgot(body:EmailBody,tasks:BackgroundTasks,db:Session=Depends(get_db)):
    require_mail();row=db.query(User).filter(User.email==str(body.email).strip().lower()).first();request_action(db,row,"reset",tasks);return {"message":GENERIC}

@router.post("/account/email/verify-request")
def verify_request(tasks:BackgroundTasks,user=Depends(current_user),db:Session=Depends(get_db)):
    require_mail();request_action(db,db.get(User,user["user_id"]),"verify",tasks);return {"message":GENERIC}

def consume(db,token,purpose):
    key=hashlib.sha256(token.encode()).hexdigest();now=datetime.utcnow();action=db.get(AccountAction,key)
    row=db.get(User,action.user_id) if action else None
    if not action or not row or action.purpose!=purpose or action.expires_at<=now or action.consumed_at or not secrets.compare_digest(action.password_fingerprint,hashlib.sha256(row.password_hash.encode()).hexdigest()):raise HTTPException(400,"Bağlantı geçersiz, kullanılmış veya süresi dolmuş.")
    if db.query(AccountAction).filter(AccountAction.token_hash==key,AccountAction.consumed_at.is_(None),AccountAction.expires_at>now).update({"consumed_at":now},synchronize_session=False)!=1:
        db.rollback();raise HTTPException(400,"Bağlantı geçersiz, kullanılmış veya süresi dolmuş.")
    return row

@router.post("/auth/email/verify")
def verify_email(body:TokenBody,db:Session=Depends(get_db)):
    row=consume(db,body.token,"verify")
    if db.query(User).filter(User.id==row.id,User.password_hash==row.password_hash).update({"email_verified_at":datetime.utcnow()},synchronize_session=False)!=1:
        db.rollback();raise HTTPException(400,"Hesap değişmiş. Yeni doğrulama bağlantısı isteyin.")
    db.commit();return {"ok":True}

@router.post("/auth/password/reset")
def reset(body:ResetBody,response:Response,tasks:BackgroundTasks,db:Session=Depends(get_db)):
    row=consume(db,body.token,"reset");old=row.password_hash
    if verify_password(body.new_password,old):db.rollback();raise HTTPException(422,"Yeni şifre mevcut şifreden farklı olmalı.")
    if db.query(User).filter(User.id==row.id,User.password_hash==old).update({"password_hash":hash_password(body.new_password)},synchronize_session=False)!=1:
        db.rollback();raise HTTPException(400,"Hesap değişmiş. Yeni bir sıfırlama bağlantısı isteyin.")
    revoke(db,row);db.commit();clear_cookie(response)
    if mail_ready():tasks.add_task(deliver,row.email,"CvDoJo · Şifreniz değiştirildi","Hesabınızın şifresi değiştirildi. Bu işlemi siz yapmadıysanız kurum yöneticinize başvurun.")
    return {"ok":True}
