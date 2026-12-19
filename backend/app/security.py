import os
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from .database import DATA_DIR, get_db
from .names import person_name
from .models import User, AuthSession
from .runtime import PRODUCTION,DEPLOYED

SECRET = os.getenv("JWT_SECRET", "")
if len(SECRET) < 48:
    if PRODUCTION:
        raise RuntimeError("Üretimde en az 48 karakterlik JWT_SECRET tanımlanmalı.")
    key_file = DATA_DIR / ".session-key"
    if not key_file.exists():
        key_file.write_text(secrets.token_urlsafe(64), encoding="utf-8")
    SECRET = key_file.read_text(encoding="utf-8").strip()

passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash(secrets.token_urlsafe(32))
COOKIE = "cvdojo_session"
ORIGINS = [s.strip() for s in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if s.strip()]
if DEPLOYED:
    from urllib.parse import urlparse
    ORIGINS=[s for s in ORIGINS if s.startswith("https://")]
    for origin in [os.getenv("PUBLIC_APP_URL",""),"https://"+os.getenv("VERCEL_URL","") if os.getenv("VERCEL_URL") else ""]:
        parsed=urlparse(origin)
        if parsed.scheme=="https" and parsed.hostname and not parsed.username and not parsed.password:
            value=f"https://{parsed.netloc}"
            if value not in ORIGINS:ORIGINS.append(value)
    if not ORIGINS:raise RuntimeError("Vercel için HTTPS ALLOWED_ORIGINS veya PUBLIC_APP_URL tanımlanmalı.")

def hash_password(value: str) -> str:
    return passwords.hash(value)

def verify_password(value: str, hashed: str) -> bool:
    try:
        return passwords.verify(value, hashed)
    except Exception:
        return False

def current_user(request: Request, db: Session = Depends(get_db)) -> dict:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Devam etmek için hesabınıza giriş yapın.")
    try:
        payload = jwt.decode(token, SECRET, algorithms=["HS256"], audience="cvdojo", options={"require": ["exp", "iat", "sub", "jti"]})
        user = db.query(User).filter(User.email == payload["sub"]).first()
        session = db.get(AuthSession, payload["jti"])
        if not session or session.email != payload["sub"] or session.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
            raise ValueError("Session revoked")
        if not user or not secrets.compare_digest(payload.get("pwd", ""), hashlib.sha256(user.password_hash.encode()).hexdigest()):
            raise ValueError("Account changed")
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(401, "Oturumunuz sona erdi. Yeniden giriş yapın.")
    return {"sub": user.email, "role": user.role, "name": person_name(user.name), "user_id": user.id}

def issue_session(user, response, db):
    now = datetime.now(timezone.utc)
    session_id = secrets.token_hex(32)
    expires = now + timedelta(minutes=30)
    db.query(AuthSession).filter(AuthSession.expires_at < now.replace(tzinfo=None)).delete()
    db.add(AuthSession(id=session_id, email=user.email, expires_at=expires.replace(tzinfo=None)))
    db.commit()
    token = jwt.encode({"jti": session_id, "sub": user.email, "pwd": hashlib.sha256(user.password_hash.encode()).hexdigest(), "iat": now, "exp": now + timedelta(minutes=30), "aud": "cvdojo"}, SECRET, algorithm="HS256")
    response.set_cookie(COOKIE, token, httponly=True, secure=PRODUCTION, samesite="strict", max_age=1800, path="/")
    response.headers["Cache-Control"] = "no-store"
    return {"token": "", "role": user.role, "name": person_name(user.name), "email": user.email}


def rate_principal(request: Request) -> str:
    """Use only signed identities; never trust caller-supplied proxy headers."""
    token = request.cookies.get(COOKIE)
    if token:
        try:
            payload = jwt.decode(token, SECRET, algorithms=["HS256"], audience="cvdojo", options={"require": ["exp", "iat", "sub", "jti"]})
            return "user:" + hashlib.sha256(payload["sub"].encode()).hexdigest()
        except jwt.PyJWTError:
            pass
    return "ip:" + (request.client.host if request.client else "unknown")
