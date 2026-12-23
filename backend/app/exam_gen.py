import json

MCQ = {
    "Python": {
        "prompt": "Bir listenin eleman sayısını veren ifade hangisidir?",
        "options": ["len(kayitlar)", "kayitlar.size()", "count(kayitlar)", "kayitlar.length"],
        "answer": 0,
    },
    "FastAPI": {
        "prompt": "FastAPI'de JSON gövdesini doğrulamak için hangisi kullanılır?",
        "options": ["Pydantic modeli", "Sadece düz metin", "CSS sınıfı", "SQL tetikleyicisi"],
        "answer": 0,
    },
    "PostgreSQL": {
        "prompt": "İki tabloyu ortak bir alanla birleştiren ifade hangisidir?",
        "options": ["JOIN", "STYLE", "RENDER", "COMMIT yalnız başına"],
        "answer": 0,
    },
    "Docker": {
        "prompt": "Bir uygulamanın imaj tarifi hangi dosyada yazılır?",
        "options": ["Dockerfile", "package.css", "readme.pdf", "index.html"],
        "answer": 0,
    },
    "REST": {
        "prompt": "Var olan bir kaydı güncellemek için yaygın fiil hangisidir?",
        "options": ["PUT veya PATCH", "TRACE", "OPTIONS yalnız başına", "CONNECT"],
        "answer": 0,
    },
    "Git": {
        "prompt": "Yerel değişikliği dal geçmişine yazan komut hangisidir?",
        "options": ["git commit", "git css", "git paint", "git listen"],
        "answer": 0,
    },
    "Pytest": {
        "prompt": "Pytest'te bir koşulun doğru olduğunu söyleyen ifade hangisidir?",
        "options": ["assert", "paint", "style", "render"],
        "answer": 0,
    },
    "React": {
        "prompt": "React'te değişince yeniden çizen durum hangisiyle tutulur?",
        "options": ["useState", "useCss", "useSql", "usePdf"],
        "answer": 0,
    },
    "Next.js": {
        "prompt": "Next.js App Router'da bir adres hangi dosyayla oluşur?",
        "options": ["page.tsx", "schema.sql", "Dockerfile", "pytest.ini"],
        "answer": 0,
    },
    "TypeScript": {
        "prompt": "TypeScript'in derlemeden önce yakaladığı şey hangisidir?",
        "options": ["Tür uyuşmazlığı", "Ekran rengi", "Ofis konumu", "Maaş bordrosu"],
        "answer": 0,
    },
    "JavaScript": {
        "prompt": "Dizideki çift sayıları seçmek için hangi metot uygundur?",
        "options": ["filter", "paint", "commit", "style"],
        "answer": 0,
    },
    "SQL": {
        "prompt": "Kayıtları bir alana göre sıralayan sözcük hangisidir?",
        "options": ["ORDER BY", "STYLE BY", "PAINT BY", "FLEX BY"],
        "answer": 0,
    },
    "Excel": {
        "prompt": "Bir aralığın ortalamasını veren işlev hangisidir?",
        "options": ["ORTALAMA / AVERAGE", "RENK", "KENARLIK", "YAZITIPI"],
        "answer": 0,
    },
    "Power BI": {
        "prompt": "Power BI panosunda görseli etkileşimle daraltan öğe hangisidir?",
        "options": ["Filtre veya dilimleyici", "Sayfa numarası", "Yazı tipi", "Dosya uzantısı"],
        "answer": 0,
    },
    "İstatistik": {
        "prompt": "Değerlerin ortaya yığılmasını özetleyen ölçü hangisidir?",
        "options": ["Ortalama veya medyan", "Yazı tipi", "Renk kodu", "Dosya boyutu"],
        "answer": 0,
    },
}

CODE = {
    "Python": {
        "language": "python",
        "prompt": "ciftler fonksiyonu, listedeki çift sayıları aynı sırada döndürsün.",
        "starter": "def ciftler(sayilar):\n    pass\n",
        "tests": [
            "assert ciftler([1, 2, 3, 4]) == [2, 4]",
            "assert ciftler([1, 3, 5]) == []",
        ],
    },
    "JavaScript": {
        "language": "javascript",
        "prompt": "cozum fonksiyonu, dizideki çift sayıları aynı sırada döndürsün.",
        "starter": "function cozum(sayilar) {\n  \n}\n",
        "tests": [
            "if (JSON.stringify(cozum([1,2,3,4])) !== JSON.stringify([2,4])) throw new Error('cift')",
            "if (JSON.stringify(cozum([1,3])) !== JSON.stringify([])) throw new Error('bos')",
        ],
    },
    "SQL": {
        "language": "sql",
        "prompt": "calisan tablosundan departmanı Muhendislik olanların adını, maaşı büyükten küçüğe sırala. Yalnızca ad sütunu gelsin.",
        "starter": "SELECT ad FROM calisan WHERE departman = 'Muhendislik' ORDER BY maas DESC",
        "setup": [
            "CREATE TABLE calisan (id INTEGER, ad TEXT, departman TEXT, maas INTEGER)",
            "INSERT INTO calisan VALUES (1, 'Can', 'Muhendislik', 40000)",
            "INSERT INTO calisan VALUES (2, 'Elif', 'Muhendislik', 70000)",
            "INSERT INTO calisan VALUES (3, 'Mert', 'Urun', 50000)",
        ],
        "expected": [["Elif"], ["Can"]],
    },
}


def _mcq(skill: str, level: str) -> dict:
    bank = MCQ.get(skill)
    if not bank:
        return {
            "kind": "mcq",
            "skill": skill,
            "points": 20,
            "prompt": f"{level} seviyede {skill} için hangisi daha doğru bir iş alışkanlığıdır?",
            "options": [
                f"{skill} işini küçük, denenebilir adımlara bölmek",
                "Hata çıktısını okumadan teslim etmek",
                "Aynı işi kopyalayıp kaynağını gizlemek",
                "Gereksinimi sormadan kapsamı büyütmek",
            ],
            "answer": "0",
        }
    return {
        "kind": "mcq",
        "skill": skill,
        "points": 20,
        "prompt": f"{level} · {bank['prompt']}",
        "options": bank["options"],
        "answer": str(bank["answer"]),
    }


def _scenario(title: str, level: str) -> dict:
    return {
        "kind": "scenario",
        "skill": "Takım çalışması",
        "points": 25,
        "prompt": (
            f"{level} seviyesinde {title} pozisyonunda çalışırken ortak bir işte ekip arkadaşının hatasını fark ettin. "
            "Nasıl geri bildirim verirsin? Somut yaz."
        ),
        "keywords": ["geri bildirim", "örnek", "çözüm", "saygı"],
    }


def _open_gap(skill: str, level: str, self_test: bool = False, missing: bool = False) -> dict:
    if self_test or not missing:
        prompt = f"{level} seviyede {skill} bilgini bir iş örneğiyle anlat. Ne yaptığını ve sonucu yaz."
    else:
        prompt = (
            f"CV metninde {skill} gereksinimi için kanıt bulunamadı. {level} seviyede bu yetkinliği bir iş örneğiyle nasıl gösterirsin? "
            "Ne yaptığını ve sonucu yaz."
        )
    return {
        "kind": "open",
        "skill": skill,
        "points": 25,
        "prompt": prompt,
        "keywords": [skill.lower(), "örnek", "sonuç"],
    }


def _code(skill: str) -> dict | None:
    bank = CODE.get(skill)
    if not bank:
        return None
    payload = {
        "kind": "code",
        "skill": skill,
        "points": 30,
        "prompt": bank["prompt"],
        "starter": bank["starter"],
        "language": bank["language"],
    }
    if bank["language"] == "sql":
        payload["setup"] = bank["setup"]
        payload["expected"] = bank["expected"]
    else:
        payload["tests"] = bank["tests"]
    return payload


def generate_questions(
    title: str, level: str, required: list[str], missing: list[str], self_test: bool = False
) -> list[dict]:
    ordered = []
    for skill in missing + required:
        if skill not in ordered and skill not in ("İletişim", "Takım çalışması", "Problem çözme", "Liderlik"):
            ordered.append(skill)
    if not ordered:
        ordered = ["Problem çözme"]

    questions = [_mcq(ordered[0], level)]
    focus = ordered[1] if len(ordered) > 1 else ordered[0]
    questions.append(_open_gap(focus, level, self_test, missing=focus in missing))
    questions.append(_scenario(title, level))
    for skill in ordered:
        coded = _code(skill)
        if coded:
            questions.append(coded)
            break
    return questions


def pack_question(question: dict) -> tuple[str, str]:
    """Seçenekler ve cevap anahtarını ayrı metinlerde sakla."""
    if question["kind"] == "mcq":
        return json.dumps(question["options"], ensure_ascii=False), question["answer"]
    if question["kind"] == "code":
        secret = {"language": question["language"]}
        if question["language"] == "sql":
            secret["setup"] = question["setup"]
            secret["expected"] = question["expected"]
        else:
            secret["tests"] = question["tests"]
        return json.dumps({"starter": question["starter"]}, ensure_ascii=False), json.dumps(secret, ensure_ascii=False)
    return "[]", json.dumps(question["keywords"], ensure_ascii=False)
