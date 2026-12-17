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
    ("C#", ("c#", "csharp")),
    ("C++", ("c++", "cpp")),
    (".NET", (".net", "dotnet")),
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
    return re.search(_term_pattern(needle), haystack) is not None


def _term_pattern(needle: str) -> str:
    # Apply boundaries to phrases and punctuated technologies too: C++ is not
    # C, and Node.jsx / NotNode.jsExtra are not Node.js.
    phrase = r"\s+".join(re.escape(part) for part in needle.split())
    left = r"(?<![a-z0-9_.])" if needle == "js" else r"(?<![a-z0-9_])"
    return rf"{left}{phrase}(?![a-z0-9_+#])"


def positive_occurrences(text: str, needle: str):
    """Exclude explicit denials/goals only; this is not a language model."""
    for match in re.finditer(_term_pattern(needle), text):
        before = text[max(0, match.start()-120):match.start()]
        after = text[match.end():match.end()+160]
        listing = r"(?:\s*(?:,|ve|and|/)\s*[a-z0-9.+#-]+){0,6}"
        denial = r"(?:bilmiyorum|kullanmadim|kullanmiyorum|kullanmis degilim|deneyimsizim|(?:hic\s+)?(?:deneyimim|bilgim|tecrubem)\s+(?:yok|bulunmuyor|yoktur)|ogrenmek\s+istiyorum|ogrenmeyi\s+planliyorum|(?:no|without)\s+experience|not\s+(?:known|used))\b"
        if re.match(rf"{listing}\s*(?:(?:ile|konusunda|hakkinda)\s+)?{denial}", after):
            continue
        if re.search(r"(?:\b(?:no|without)\s+(?:(?:professional|practical|prior)\s+)?(?:experience|knowledge)(?:\s+(?:with|of|in))?|\b(?:do not|don't)\s+(?:know|use)|\b(?:want|plan|planning)\s+to\s+learn)\s*$", before):
            continue
        yield match


# Bir teknolojinin CV'de geçmesi, dayandığı temel beceriyi de karşılar.
IMPLIES: dict[str, tuple[str, ...]] = {
    "FastAPI": ("Python",),
    "Django": ("Python",),
    "Flask": ("Python",),
    "NestJS": ("Node.js",),
    "Next.js": ("React",),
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
        if any(next(positive_occurrences(folded, fold(alias)), None) for alias in aliases):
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
        if fold(match) not in {fold(value) for value in resolved}:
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
        matrix = TfidfVectorizer(preprocessor=fold, ngram_range=(1, 2), use_idf=False, binary=True).fit_transform(documents)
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
        # An explicit denial of the target takes precedence over an inferred
        # relation (e.g. "FastAPI ... Python bilmiyorum").
        target_seen = any(_contains(folded_cv, fold(needle)) for needle in needles)
        direct = any(next(positive_occurrences(folded_cv, fold(needle)), None) for needle in needles)
        found = direct or (not target_seen and skill in expanded)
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
    # Explicit skill coverage and binary term overlap, not semantic understanding.
    skill_weight, text_weight = scoring_weights(required)
    combined = skill_weight * skill_ratio + text_weight * semantic
    score = int(round(max(0.0, min(1.0, combined)) * 100))
    extra = [skill for skill in present if skill not in required][:12]

    if not required:
        tone = "İlanda yetkinlik listesi tanımlanmadığı için yalnızca metin benzerliği hesaplandı."
    elif score >= 80:
        tone = "Pozisyonla güçlü bir örtüşme var."
    elif score >= 60:
        tone = "CV metni ile pozisyon gereksinimleri arasında kısmi bir örtüşme var."
    else:
        tone = "Aranan yetkinliklerin önemli bir kısmı CV'de görünmüyor."

    gap = ", ".join(missing[:4]) if missing else "aranan tüm yetkinlikler için metinsel eşleşme bulundu"
    summary = tone if not required else (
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


def scoring_weights(required: list[str]) -> tuple[float, float]:
    return (0.7, 0.3) if required else (0.0, 1.0)
