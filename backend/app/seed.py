import hashlib
import json
from pathlib import Path

from fpdf import FPDF
from sqlalchemy.orm import Session

from .database import SAMPLE_DIR
from .models import Application, Job, User

DEMO_PASSWORD = "demo123"


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _pdf(path: Path, lines: list[str]) -> None:
    if path.exists():
        return
    pdf = FPDF()
    pdf.add_page()
    pdf.add_font("Arial", "", r"C:\Windows\Fonts\arial.ttf")
    pdf.set_font("Arial", size=12)
    for line in lines:
        pdf.multi_cell(0, 8, line)
        pdf.ln(1)
    pdf.output(str(path))


def ensure_sample_cv() -> None:
    _pdf(
        SAMPLE_DIR / "ornek-cv.pdf",
        [
            "Elif Kara",
            "Yazılım Geliştirici",
            "",
            "İletişim: elif.kara@ornek.com | İstanbul",
            "",
            "Yetenekler",
            "Python, FastAPI, PostgreSQL, Docker, Git, REST, SQL, Pytest, Linux",
            "",
            "Deneyim",
            "Yazılım Stajyeri, Nova Labs (2024-2025)",
            "FastAPI ile iç araçlar geliştirdim. PostgreSQL sorgularını iyileştirdim.",
            "Docker ile yerel geliştirme ortamı kurdum. Git akışında kod incelemesi yaptım.",
            "",
            "Eğitim",
            "Bilgisayar Mühendisliği, lisans",
            "",
            "Projeler",
            "Aday eşleştirme prototipi: CV metninden yetkinlik çıkarma ve skor üretme.",
        ],
    )


JOBS = [
    {
        "title": "Backend Geliştirici",
        "department": "Mühendislik",
        "level": "Mid",
        "location": "İstanbul / Hibrit",
        "description": (
            "İşe alım platformunun API katmanını geliştirecek bir backend geliştirici arıyoruz. "
            "Aday; Python ve FastAPI ile servis yazmalı, PostgreSQL veri modelini sahiplenmeli, "
            "REST uçlarını test etmeli ve Docker ile çalışmaya alışkın olmalıdır."
        ),
        "skills": ["Python", "FastAPI", "PostgreSQL", "Docker", "REST", "Git", "Pytest"],
    },
    {
        "title": "Frontend Geliştirici",
        "department": "Ürün",
        "level": "Junior",
        "location": "Uzaktan",
        "description": (
            "Aday ve insan kaynakları ekranlarını React ve Next.js ile kuracak bir frontend "
            "geliştirici arıyoruz. TypeScript, Tailwind ve erişilebilir arayüz deneyimi beklenir."
        ),
        "skills": ["React", "Next.js", "TypeScript", "Tailwind", "JavaScript", "Git"],
    },
    {
        "title": "Veri Analisti",
        "department": "İnsan Kaynakları",
        "level": "Junior",
        "location": "Ankara / Hibrit",
        "description": (
            "İşe alım hunisindeki veriyi yorumlayacak bir analist arıyoruz. SQL, Excel ve "
            "Power BI ile rapor üretmeli; temel istatistik okuryazarlığı olmalıdır."
        ),
        "skills": ["SQL", "Excel", "Power BI", "İstatistik", "Python"],
    },
]


SEEDED = [
    {
        "job": "Backend Geliştirici",
        "name": "Elif Kara",
        "email": "elif.kara@ornek.com",
        "stage": "on_eleme",
        "text": """
Elif Kara
Yazılım Geliştirici
Yetenekler
Python, FastAPI, PostgreSQL, Docker, Git, REST, Pytest, Linux
Deneyim
Nova Labs'te FastAPI servisleri ve PostgreSQL şeması üzerinde çalıştım.
Docker ile ortamları ayağa kaldırdım. Pytest ile birim test yazdım.
Eğitim
Bilgisayar Mühendisliği
Projeler
CV metninden yetkinlik çıkaran bir eşleştirme prototipi.
""",
    },
    {
        "job": "Frontend Geliştirici",
        "name": "Mert Aydın",
        "email": "mert.aydin@ornek.com",
        "stage": "basvuru",
        "text": """
Mert Aydın
Arayüz Geliştirici
Yetenekler
React, Next.js, TypeScript, Tailwind, JavaScript, Git, HTML, CSS
Deneyim
Okul kulübü sitesini Next.js ile yeniledim. Tailwind ile bileşen kütüphanesi çıkardım.
Eğitim
Yönetim Bilişim Sistemleri
Projeler
Etkinlik takvimi arayüzü.
""",
    },
    {
        "job": "Backend Geliştirici",
        "name": "Can Demir",
        "email": "can.demir@ornek.com",
        "stage": "basvuru",
        "text": """
Can Demir
Bilgisayar Mühendisliği öğrencisi
Yetenekler
Java, Spring, SQL, Git, İletişim
Deneyim
Bir dönem Java ile masaüstü envanter uygulaması geliştirdim.
Eğitim
Bilgisayar Mühendisliği, 3. sınıf
Projeler
Kütüphane ödünç takip sistemi.
""",
    },
    {
        "job": "Veri Analisti",
        "name": "Zeynep Uslu",
        "email": "zeynep.uslu@ornek.com",
        "stage": "sinav",
        "text": """
Zeynep Uslu
Veri Analisti
Yetenekler
SQL, Excel, Power BI, İstatistik, Python, Pandas
Deneyim
Perakende stajında satış verisini SQL ile çekip Power BI panolarına döktüm.
Eğitim
İstatistik lisans
Projeler
İşe alım süresi kokpiti.
""",
    },
]


def seed(db: Session) -> None:
    ensure_sample_cv()
    if db.query(User).count() == 0:
        db.add_all(
            [
                User(
                    name="Deniz Aksoy",
                    email="ik@irmap.local",
                    password_hash=hash_password(DEMO_PASSWORD),
                    role="recruiter",
                ),
                User(
                    name="Elif Kara",
                    email="aday@irmap.local",
                    password_hash=hash_password(DEMO_PASSWORD),
                    role="candidate",
                ),
            ]
        )
        db.commit()

    if db.query(Job).count() > 0:
        return

    from .cv_parser import split_sections
    from .matcher import match_cv

    jobs = []
    for item in JOBS:
        job = Job(
            title=item["title"],
            department=item["department"],
            level=item["level"],
            location=item["location"],
            description=item["description"],
            skills_json=json.dumps(item["skills"], ensure_ascii=False),
        )
        db.add(job)
        jobs.append(job)
    db.commit()
    by_title = {job.title: job for job in jobs}

    for item in SEEDED:
        job = by_title[item["job"]]
        skills = json.loads(job.skills_json)
        result = match_cv(item["text"], job.description, skills)
        db.add(
            Application(
                job_id=job.id,
                full_name=item["name"],
                email=item["email"],
                cv_filename="ornek-metin.txt",
                cv_text=item["text"].strip(),
                sections_json=json.dumps(split_sections(item["text"]), ensure_ascii=False),
                score=result["score"],
                skill_score=result["skill_score"],
                semantic_score=result["semantic_score"],
                matched_json=json.dumps(result["matched_skills"], ensure_ascii=False),
                missing_json=json.dumps(result["missing_skills"], ensure_ascii=False),
                extra_json=json.dumps(result["extra_skills"], ensure_ascii=False),
                summary=result["summary"],
                stage=item["stage"],
            )
        )
    db.commit()
