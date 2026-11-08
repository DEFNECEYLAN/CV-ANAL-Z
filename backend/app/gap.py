from .matcher import match_required_skills, canonicalize_required

SOCIAL = ("İletişim", "Takım çalışması", "Problem çözme", "Liderlik")

TIPS = {
    "Python": "Küçük fonksiyonlar yazıp uç durumları örneklerle dene.",
    "FastAPI": "Bir uç nokta, şema ve hata yanıtı içeren mini bir servis kur.",
    "PostgreSQL": "İlişki, indeks ve bir JOIN sorgusu çalıştır.",
    "Docker": "Tek servis için Dockerfile yazıp yerelde ayağa kaldır.",
    "REST": "Kaynak, fiil ve durum kodu eşlemesini bir örnekle yaz.",
    "Git": "Dal açıp küçük bir değişiklikle birleştirme akışını tekrarla.",
    "Pytest": "Bir fonksiyon için doğru, yanlış ve sınır testi yaz.",
    "React": "Durumlu bir bileşen ve bir liste render’ı kur.",
    "Next.js": "İki sayfa ve bir form içeren küçük bir uygulama çıkar.",
    "TypeScript": "Any kullanmadan bir fonksiyonun tipini yaz.",
    "Tailwind": "Aynı kartı yalnızca yardımcı sınıflarla yerleştir.",
    "JavaScript": "Dizi metotlarıyla bir filtre ve dönüşüm yaz.",
    "SQL": "Filtre, sıralama ve gruplama içeren üç sorgu çöz.",
    "Excel": "Bir tabloyu özet tablo ve basit bir grafik haline getir.",
    "Power BI": "Tek kaynaklı bir pano ve bir filtre kur.",
    "İstatistik": "Ortalama, yayılım ve bir karşılaştırma cümlesi kur.",
    "İletişim": "Teknik bir kararı jargonsuz üç cümleyle anlat.",
    "Takım çalışması": "Bir anlaşmazlıkta nasıl uzlaştığını somut yaz.",
    "Problem çözme": "Sorunu, denediğin adımı ve sonucu ayrı ayrı yaz.",
    "Liderlik": "Bir işi bölüp başkasına devrettiğin bir örneği anlat.",
}


def expected_social(level: str) -> list[str]:
    expected = ["İletişim", "Takım çalışması", "Problem çözme"]
    if level.strip().casefold() == "senior":
        expected.append("Liderlik")
    return expected


def _item(skill: str) -> dict:
    return {"skill": skill, "tip": TIPS.get(skill, f"{skill} için küçük bir örnek çalışma çıkar.")}


def build_gap(cv_text: str, required: list[str], level: str) -> dict:
    required = canonicalize_required(required)
    classification = match_required_skills(cv_text, required + expected_social(level))
    present = set(classification["matched"])
    technical_required = [skill for skill in required if skill not in SOCIAL]
    social_required = expected_social(level)
    for skill in required:
        if skill in SOCIAL and skill not in social_required:
            social_required.append(skill)

    technical_missing = [_item(skill) for skill in technical_required if skill not in present]
    technical_matched = [skill for skill in technical_required if skill in present]
    social_missing = [_item(skill) for skill in social_required if skill not in present]
    social_matched = [skill for skill in social_required if skill in present]

    if not technical_missing and not social_missing:
        narrative = "Aranan teknik ve beklenen sosyal yetkinlikler CV metninde görünüyor."
    else:
        tech = ", ".join(item["skill"] for item in technical_missing) or "yok"
        social = ", ".join(item["skill"] for item in social_missing) or "yok"
        narrative = (
            f"CV’de kanıt bulunamayan teknik gereksinimler: {tech}. Sosyal beklentiler: {social}. "
            "Sosyal beklentiler ilan seviyesine göre önerilir; puana yalnızca ilanda açıkça arananlar katılır. Metinde bulunmaması adayın bu becerilere sahip olmadığını göstermez."
        )
    return {
        "technical_matched": technical_matched,
        "technical_missing": technical_missing,
        "social_matched": social_matched,
        "social_missing": social_missing,
        "narrative": narrative,
    }
