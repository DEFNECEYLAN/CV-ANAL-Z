import re
import unicodedata


# Kanonic ad ve CV/ilan metninde aranacak takma adlar.
SKILL_LEXICON: list[tuple[str, tuple[str, ...]]] = [
    ("Python", ("python",)),
    ("FastAPI", ("fastapi", "fast api")),
    ("Django", ("django",)),
    ("Flask", ("flask",)),
    ("Node.js", ("node.js", "nodejs", "node js")),
    ("NestJS", ("nestjs", "nest.js")),
    ("TypeScript", ("typescript",)),
    ("JavaScript", ("javascript", "js")),
    ("React", ("react", "react.js", "reactjs")),
    ("Next.js", ("next.js", "nextjs", "next js")),
    ("Vue", ("vue", "vue.js", "vuejs")),
    ("HTML", ("html", "html5")),
    ("CSS", ("css", "css3")),
    ("Tailwind", ("tailwind", "tailwindcss")),
    ("SQL", ("sql",)),
    ("PostgreSQL", ("postgresql", "postgres")),
    ("MySQL", ("mysql",)),
    ("MongoDB", ("mongodb", "mongo")),
    ("Redis", ("redis",)),
    ("Docker", ("docker",)),
    ("Kubernetes", ("kubernetes", "k8s")),
    ("Git", ("git", "github", "gitlab")),
    ("REST", ("rest", "restful")),
    ("GraphQL", ("graphql",)),
    ("Java", ("java",)),
    ("Spring", ("spring boot", "spring")),
    ("C#", ("c#", "csharp", ".net", "dotnet")),
    ("Go", ("golang",)),
    ("Rust", ("rust",)),
    ("PHP", ("php",)),
    ("Laravel", ("laravel",)),
    ("AWS", ("aws", "amazon web services")),
    ("Azure", ("azure",)),
    ("Linux", ("linux",)),
    ("Pandas", ("pandas",)),
    ("NumPy", ("numpy",)),
    ("Scikit-learn", ("scikit-learn", "sklearn")),
    ("Machine Learning", ("machine learning", "makine öğrenmesi", "makine ogrenmesi")),
    ("NLP", ("nlp", "doğal dil", "dogal dil")),
    ("LangChain", ("langchain",)),
    ("OpenAI", ("openai", "gpt")),
    ("Power BI", ("power bi", "powerbi")),
    ("Excel", ("excel",)),
    ("Tableau", ("tableau",)),
    ("İstatistik", ("istatistik", "statistics")),
    ("Figma", ("figma",)),
    ("Jest", ("jest",)),
    ("Pytest", ("pytest",)),
    ("CI/CD", ("ci/cd", "github actions")),
    ("İletişim", ("iletişim", "iletisim", "communication")),
    ("Takım çalışması", ("takım çalışması", "takim calismasi", "teamwork")),
    ("Problem çözme", ("problem çözme", "problem cozme")),
    ("Liderlik", ("liderlik", "leadership")),
]


def fold(value: str) -> str:
    text = unicodedata.normalize("NFKD", value.casefold())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("ı", "i")
    return text


def _contains(haystack: str, needle: str) -> bool:
    if " " in needle or any(ch in needle for ch in ".#+/"):
        return needle in haystack
    return re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", haystack) is not None


# Bir teknolojinin CV'de geçmesi, dayandığı temel beceriyi de karşılar.
IMPLIES: dict[str, tuple[str, ...]] = {
    "FastAPI": ("Python", "REST"),
    "Django": ("Python",),
    "Flask": ("Python",),
    "NestJS": ("Node.js", "TypeScript"),
    "Next.js": ("React", "JavaScript", "TypeScript"),
    "React": ("JavaScript",),
    "Vue": ("JavaScript",),
    "PostgreSQL": ("SQL",),
    "MySQL": ("SQL",),
    "Pandas": ("Python",),
    "NumPy": ("Python",),
    "Scikit-learn": ("Python", "Machine Learning"),
    "Tailwind": ("CSS",),
    "Spring": ("Java",),
    "Laravel": ("PHP",),
}


def extract_skills(text: str) -> list[str]:
    folded = fold(text)
    found: list[str] = []
    for canonical, aliases in SKILL_LEXICON:
        if any(_contains(folded, fold(alias)) for alias in aliases):
            found.append(canonical)
    return found


def canonicalize_required(skills: list[str]) -> list[str]:
    resolved: list[str] = []
    for raw in skills:
        item = raw.strip()
        if not item:
            continue
        folded = fold(item)
        match = next(
            (
                canonical
                for canonical, aliases in SKILL_LEXICON
                if folded == fold(canonical) or any(folded == fold(alias) for alias in aliases)
            ),
            item,
        )
        if match not in resolved:
            resolved.append(match)
    return resolved


def expand_skills(skills: list[str]) -> set[str]:
    expanded = set(skills)
    pending = list(skills)
    while pending:
        skill = pending.pop()
        for implied in IMPLIES.get(skill, ()):
            if implied not in expanded:
                expanded.add(implied)
                pending.append(implied)
    return expanded


def _semantic_score(job_text: str, cv_text: str) -> float:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    documents = [job_text, cv_text]
    try:
        # İki belgede IDF, ortak kelimelerin ağırlığını düşürür. Örtüşmeyi
        # göstermek için terim frekansı üzerinden kosinüs kullanıyoruz.
        matrix = TfidfVectorizer(ngram_range=(1, 2), use_idf=False).fit_transform(documents)
        value = float(cosine_similarity(matrix[0], matrix[1])[0][0])
    except ValueError:
        value = 0.0
    return max(0.0, min(1.0, value))


def match_required_skills(cv_text: str, required_skills: list[str]) -> dict:
    required = canonicalize_required(required_skills)
    present = extract_skills(cv_text)
    expanded = expand_skills(present)
    folded_cv = fold(cv_text)
    matched: list[str] = []
    missing: list[str] = []
    for skill in required:
        aliases = next((aliases for name, aliases in SKILL_LEXICON if name == skill), (skill,))
        needles = (skill, *aliases)
        found = skill in expanded or any(_contains(folded_cv, fold(needle)) for needle in needles)
        if found:
            matched.append(skill)
        else:
            missing.append(skill)

    return {"required": required, "present": present, "matched": matched, "missing": missing}


def match_cv(cv_text: str, description: str, required_skills: list[str]) -> dict:
    classification = match_required_skills(cv_text, required_skills)
    required, present = classification["required"], classification["present"]
    matched, missing = classification["matched"], classification["missing"]
    skill_ratio = (len(matched) / len(required)) if required else 0.0
    job_text = f"{description}\n{' '.join(required)}"
    semantic = _semantic_score(job_text, cv_text)
    # Yetkinlik örtüşmesi baskın; TF-IDF kosinüs benzerliği semantik katman.
    combined = 0.7 * skill_ratio + 0.3 * semantic
    score = int(round(max(0.0, min(1.0, combined)) * 100))
    extra = [skill for skill in present if skill not in required][:12]

    if score >= 80:
        tone = "Pozisyonla güçlü bir örtüşme var."
    elif score >= 60:
        tone = "CV metni ile pozisyon gereksinimleri arasında kısmi bir örtüşme var."
    else:
        tone = "Aranan yetkinliklerin önemli bir kısmı CV'de görünmüyor."

    gap = ", ".join(missing[:4]) if missing else "aranan tüm yetkinlikler için metinsel eşleşme bulundu"
    summary = (
        f"{tone} Aranan {len(required)} yetkinliğin {len(matched)} tanesi bulundu. "
        f"CV’de eşleşme bulunamayan gereksinimler: {gap}." if missing else
        f"{tone} Aranan {len(required)} yetkinliğin {len(matched)} tanesi için metinsel eşleşme bulundu."
    )

    return {
        "score": score,
        "skill_score": int(round(skill_ratio * 100)),
        "semantic_score": int(round(semantic * 100)),
        "matched_skills": matched,
        "missing_skills": missing,
        "extra_skills": extra,
        "summary": summary,
    }
