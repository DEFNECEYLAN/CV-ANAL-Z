"""Run from backend: .venv/Scripts/python.exe -m scripts.create_recruiter"""
from getpass import getpass
from app.database import Base, engine, SessionLocal
from app.models import User
from app.security import hash_password
from pydantic import TypeAdapter, EmailStr

def main():
    name = input("Ad soyad: ").strip()
    email = str(TypeAdapter(EmailStr).validate_python(input("Kurumsal e-posta: ").strip())).lower()
    password = getpass("Şifre (en az 12 karakter): ")
    if len(name) < 3 or len(password) < 12 or len(password) > 128:
        raise SystemExit("Ad veya şifre koşulları sağlanmadı.")
    if password != getpass("Şifre tekrar: "):
        raise SystemExit("Şifreler eşleşmiyor.")
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            raise SystemExit("Bu e-posta zaten kayıtlı.")
        db.add(User(name=name, email=email, password_hash=hash_password(password), role="recruiter"))
        db.commit()
    print("İK hesabı oluşturuldu.")

if __name__ == "__main__":
    main()
