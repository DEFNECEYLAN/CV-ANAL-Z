"""Candidate-controlled portfolios, visible to recruiters through applications."""
import json
import unicodedata
from typing import Literal
from datetime import date,datetime,timezone,timedelta
from uuid import UUID

from fastapi import APIRouter,Depends,HTTPException
from pydantic import BaseModel,ConfigDict,Field,HttpUrl,StrictBool,StrictInt,field_validator,model_validator
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from .database import get_db
from .models import Application,CandidateProfile,ProfileRevision,User
from .security import current_user

router=APIRouter()


def secure_link(value):
    if not value:return ""
    parsed=HttpUrl(value)
    if parsed.scheme!="https" or parsed.username or parsed.password or any(char.isspace() for char in value):
        raise ValueError("Kimlik bilgisi içermeyen HTTPS bağlantısı kullanın.")
    normalized=str(parsed)
    if len(normalized)>1500:raise ValueError("Bağlantı en fazla 1500 karakter olabilir.")
    return normalized


class TextModel(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)

    @field_validator("*",mode="before")
    @classmethod
    def safe_text(cls,value):
        if isinstance(value,str) and any(ord(c)<32 and c not in "\r\n\t" or ord(c)==127 for c in value):
            raise ValueError("Geçersiz kontrol karakteri.")
        return value


class ProjectBody(TextModel):
    id: UUID
    title: str=Field(min_length=3,max_length=120)
    role: str=Field(default="",max_length=120)
    description: str=Field(min_length=20,max_length=2000)
    technologies: list[str]=Field(default_factory=list,max_length=12)
    repository_url: str=Field(default="",max_length=1500)
    live_url: str=Field(default="",max_length=1500)

    @field_validator("repository_url","live_url")
    @classmethod
    def links(cls,value):return secure_link(value)

    @field_validator("technologies")
    @classmethod
    def technology_names(cls,values):
        result=[]
        for value in values:
            value=value.strip()
            if not value or len(value)>60 or any(ord(c)<32 for c in value):raise ValueError("Teknoloji adları 1–60 karakter olmalı.")
            if value.casefold() not in {s.casefold() for s in result}:result.append(value)
        return result


class CertificateBody(TextModel):
    id: UUID
    title: str=Field(min_length=3,max_length=160)
    issuer: str=Field(min_length=2,max_length=160)
    issued_on: date|None=None
    credential_url: str=Field(default="",max_length=1500)

    @field_validator("credential_url")
    @classmethod
    def link(cls,value):return secure_link(value)

    @field_validator("issued_on")
    @classmethod
    def issued_date(cls,value):
        if value and value>datetime.now(timezone(timedelta(hours=3))).date():raise ValueError("Sertifika tarihi gelecekte olamaz.")
        return value


class LanguageBody(TextModel):
    id: UUID
    name: str=Field(min_length=2,max_length=60)
    level: Literal["A1","A2","B1","B2","C1","C2","native"]

    @field_validator("name")
    @classmethod
    def language_name(cls,value):
        if any(ord(char)<32 for char in value):raise ValueError("Dil adı tek satır olmalı.")
        return " ".join(value.split())


class ProfileData(TextModel):
    headline: str=Field(default="",max_length=160)
    location: str=Field(default="",max_length=120)
    summary: str=Field(default="",max_length=2000)
    github_url: str=Field(default="",max_length=1500)
    portfolio_url: str=Field(default="",max_length=1500)
    share_with_recruiters: StrictBool=False
    projects: list[ProjectBody]=Field(default_factory=list,max_length=10)
    certificates: list[CertificateBody]=Field(default_factory=list,max_length=10)
    languages: list[LanguageBody]=Field(default_factory=list,max_length=10)

    @field_validator("github_url","portfolio_url")
    @classmethod
    def links(cls,value):return secure_link(value)

    @field_validator("github_url")
    @classmethod
    def github_host(cls,value):
        if value and HttpUrl(value).host not in {"github.com","www.github.com"}:
            raise ValueError("GitHub bağlantısı github.com adresine ait olmalı.")
        return value

    @model_validator(mode="after")
    def unique_items(self):
        ids=[item.id for item in [*self.projects,*self.certificates,*self.languages]]
        if len(ids)!=len(set(ids)):raise ValueError("Profil kayıtlarının kimlikleri benzersiz olmalı.")
        names=[unicodedata.normalize("NFKC",item.name).casefold().replace("\u0307","") for item in self.languages]
        if len(names)!=len(set(names)):raise ValueError("Aynı dil birden fazla eklenemez.")
        return self


class ProfileUpdate(ProfileData):
    expected_version: StrictInt=Field(ge=0,le=2147483646)
    request_id: UUID


def candidate(user=Depends(current_user)):
    if user["role"]!="candidate":raise HTTPException(403,"Bu alan aday hesaplarına özeldir.")
    return user


def pack(profile,user):
    return {**ProfileData().model_dump(mode="json"),**(json.loads(profile.data_json) if profile else {}),
            "candidate_name":user.name,"version":profile.version if profile else 0,
            "updated_at":profile.updated_at.isoformat()+"Z" if profile else None}


def replay(db,user,body):
    row=db.query(ProfileRevision).filter(ProfileRevision.request_id==str(body.request_id)).first()
    if row:
        payload=json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)
        previous=json.dumps(ProfileUpdate.model_validate(json.loads(row.payload_json)).model_dump(mode="json"),sort_keys=True,ensure_ascii=False)
        if row.author_id!=user["user_id"] or previous!=payload:
            raise HTTPException(409,"Bu işlem anahtarı farklı bir profil değişikliği için kullanılmış.")
        profile=db.get(CandidateProfile,row.profile_id);db.refresh(profile)
        return profile
    return None


@router.get("/candidate/profile")
def own_profile(user=Depends(candidate),db:Session=Depends(get_db)):
    profile=db.query(CandidateProfile).filter(CandidateProfile.candidate_user_id==user["user_id"]).first()
    return pack(profile,db.get(User,user["user_id"]))


@router.put("/candidate/profile")
def update_profile(body:ProfileUpdate,user=Depends(candidate),db:Session=Depends(get_db)):
    previous=replay(db,user,body)
    if previous:return pack(previous,db.get(User,user["user_id"]))
    db.query(User).filter(User.id==user["user_id"]).update({User.name:User.name},synchronize_session=False)
    previous=replay(db,user,body)
    if previous:return pack(previous,db.get(User,user["user_id"]))
    profile=db.query(CandidateProfile).filter(CandidateProfile.candidate_user_id==user["user_id"]).first()
    if profile:db.refresh(profile)
    if (profile.version if profile else 0)!=body.expected_version:
        raise HTTPException(409,"Profil başka bir sekmede değişmiş. Kaydedilen profili yükleyip tekrar düzenleyin.")
    data=body.model_dump(mode="json",exclude={"expected_version","request_id"})
    data_json=json.dumps(data,ensure_ascii=False)
    if profile:
        count=db.query(CandidateProfile).filter(CandidateProfile.id==profile.id,CandidateProfile.version==body.expected_version).update(
            {"data_json":data_json,"version":body.expected_version+1,"updated_at":datetime.now(timezone.utc).replace(tzinfo=None)},synchronize_session=False)
        if count!=1:db.rollback();raise HTTPException(409,"Profil değişti. Kaydedilen profili yükleyin.")
    else:
        profile=CandidateProfile(candidate_user_id=user["user_id"],data_json=data_json,version=1);db.add(profile);db.flush()
    db.add(ProfileRevision(profile_id=profile.id,author_id=user["user_id"],request_id=str(body.request_id),
        payload_json=json.dumps(body.model_dump(mode="json"),sort_keys=True,ensure_ascii=False)))
    try:db.commit()
    except IntegrityError:
        db.rollback();previous=replay(db,user,body)
        if previous:return pack(previous,db.get(User,user["user_id"]))
        raise HTTPException(409,"Profil eşzamanlı başka bir işlemle değişti. Kaydedilen profili yükleyin.")
    db.refresh(profile)
    return pack(profile,db.get(User,user["user_id"]))


@router.get("/applications/{application_id}/profile")
def application_profile(application_id:int,user=Depends(current_user),db:Session=Depends(get_db)):
    if user["role"]!="recruiter":raise HTTPException(403,"Aday profillerini bu alandan yalnızca İK ekibi inceleyebilir.")
    application=db.get(Application,application_id) if 0<application_id<=2147483647 else None
    if not application:raise HTTPException(404,"Başvuru bulunamadı.")
    owner=db.get(User,application.candidate_user_id) if application.candidate_user_id else None
    if not owner:return {"profile":None,"reason":"unlinked"}
    profile=db.query(CandidateProfile).filter(CandidateProfile.candidate_user_id==owner.id).first()
    if not profile or not json.loads(profile.data_json).get("share_with_recruiters"):
        return {"profile":None,"reason":"not_shared"}
    return {"profile":pack(profile,owner),"reason":None}
