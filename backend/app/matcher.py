import re
import unicodedata
from collections import deque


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


_PREFIX_DENIAL = re.compile(r"\b(?:(?:no|without)\s+(?:(?:professional|practical|prior)\s+)?(?:experience|knowledge)(?:\s+(?:with|of|in))?|(?:do not|don['’]t)\s+(?:know|use)|(?:do not|don['’]t)\s+have(?:\s+any)?\s+(?:experience|knowledge)(?:\s+(?:with|of|in))?|not\s+experienced(?:\s+(?:with|in))?|(?:have not|haven['’]t|never)\s+(?:used|worked with)|(?:want|plan|planning)\s+to\s+learn)\s*(?::\s*)?")
_SCOPE_BOUNDARY = re.compile(r"[.!?;](?:\s+|$)|\b(?:but|however|although|yet|ama|fakat|ancak)\b|\n\s*\n", re.MULTILINE)
_HEADING_BOUNDARY = r"(?m:^\s*(?:skills|technical skills|experience|work experience|projects|education|yetenekler|beceriler|deneyim|projeler|egitim)\s*:?\s*$)"
_CONTEXT_BOUNDARY = re.compile(r"[.!?;](?:\s+|$)|\n|" + _HEADING_BOUNDARY)
_USAGE_VERB = re.compile(r"\b(?:develop(?:ed|ing)?|built|build(?:ing)?|implement(?:ed|ing)?|design(?:ed|ing)?|maintain(?:ed|ing)?|packag(?:e|ed|ing)|deploy(?:ed|ing)?|review(?:ed|ing)?|automat(?:e|ed|ing)|wrote|writ(?:e|ing)|used|using|optimiz(?:e|ed|ing)|gelistir\w*|kullan\w*|kurdu\w*|tasarla\w*|iyilestir\w*|hazirla\w*|yazdi\w*|yayinla\w*)\b")
_USAGE_OBJECT = re.compile(r"\b(?:app(?:lication)?s?|api|services?|databases?|queries|projects?|tests?|pipelines?|deployments?|reports?|dashboards?|workflows?|systems?|uygulama\w*|servis\w*|proje\w*|sorgu\w*|test\w*|rapor\w*|sistem\w*|dagitim\w*)\b")
# Concrete business work, rather than only software projects. New Turkish
# verbs use affirmative inflections so nouns such as 'yönetim' are not actions.
_BUSINESS_VERB = re.compile(
    r"\b(?:managed|reported|coordinated|executed|operated|reconciled|scheduled|planned|produced|"
    r"yonet(?:tim|tik|ti|tiler|tiniz|tigim|tigi|iyorum|iyoruz)|"
    r"raporla(?:dim|dik|di|dilar|diniz|digim|digi|yorum|yoruz)|"
    r"yurut(?:tum|tuk|tu|tuler|tunuz|tugum|tugu|uyorum|uyoruz)|"
    r"gerceklestir(?:dim|dik|di|diler|diniz|digim|digi|iyorum|iyoruz)|"
    r"planla(?:dim|dik|di|dilar|digim|digi|yorum|yoruz)|"
    r"yap(?:tim|tik|ti|tilar|tigim|tigi|iyorum|iyoruz)|"
    r"coz(?:dum|duk|du|duler|dugum|dugu|uyorum|uyoruz))\b"
)
_BUSINESS_OBJECT = re.compile(
    r"\b(?:campaigns?|contents?|invoices?|accounts?|budgets?|reconciliations?|shipments?|inventory|"
    r"customers?|candidates?|interviews?|recruitment|designs?|websites?|ads?|tickets?|"
    r"kampanya\w*|icerik\w*|reklam\w*|web\s+site\w*|site\w*|surec\w*|"
    r"fatura\w*|cari\s+hesap\w*|butce\w*|mutabakat\w*|stok\w*|sevkiyat\w*|"
    r"tedarik\w*|depo\w*|musteri\w*|talep\w*|aday\w*|mulakat\w*|ise\s+alim\w*|"
    r"tasarim\w*|afis\w*|gorsel\w*)\b"
)


def _affirmative_action(context, action):
    before=context[:action.start()]
    after=context[action.end():]
    word=action.group()
    if re.fullmatch(r"(?:gelistirme|kullanma|kullanim|hazirlan?ma|tasarlama|iyilestirme|yayinlama)(?:si|sini|sina|i|ini|ina|nin|da|dan)?",word):return False
    if re.search(r"\b(?:not|never|without)(?:\s+been)?\s*$",before):return False
    if re.search(r"\b(?:want|plan|intend|aim)\s+to\b",before):return False
    if re.search(r"(?:madi\w*|medi\w*|miyor\w*|mamis\w*|memis\w*|mak|mek|mayi|meyi|maya|meye)$",word):return False
    if re.match(r"\s+(?:etmedim|etmedik|etmiyorum|edemiyorum)\b",after):return False
    if re.match(r"\s+(?:etmek\s+)?(?:istiyorum|planliyorum|hedefliyorum)\b",after):return False
    return True
MENTION_CREDIT = 0.5


def _negative_list_prefix(before: str) -> bool:
    scope = _SCOPE_BOUNDARY.split(before)[-1]
    triggers = list(_PREFIX_DENIAL.finditer(scope))
    if not triggers:
        return False
    tail = scope[triggers[-1].end():]
    if not tail.strip():
        return True
    parts = re.split(r",|\b(?:and|or|nor|ve|veya)\b|/", tail)
    # A preceding list must end in a separator immediately before this skill.
    # Restrict intervening material to noun/technology phrases, not new clauses.
    return len(parts)>1 and not parts[-1].strip() and all(
        re.fullmatch(r"\s*[a-z0-9.+#-]+(?:\s+[a-z0-9.+#-]+){0,3}\s*", part)
        and not re.search(r"\b(?:i|we|have|has|was|were|can|am|is|are|used|built|developed|using|want|plan)\b",part)
        for part in parts[:-1] if part.strip()
    )


def positive_occurrences(text: str, needle: str):
    """Exclude explicit denials/goals only; this is not a language model."""
    for match in re.finditer(_term_pattern(needle), text):
        before = text[max(0, match.start()-1024):match.start()]
        after = text[match.end():match.end()+160]
        listing = r"(?:\s*(?:,|ve|and|/)\s*[a-z0-9.+#-]+){0,6}"
        denial = r"(?:bilmiyorum|kullanmadim|kullanmiyorum|kullanmis degilim|deneyimsizim|(?:hic\s+)?(?:deneyimim|bilgim|tecrubem)\s+(?:yok|bulunmuyor|yoktur)|ogrenmek\s+istiyorum|ogrenmeyi\s+planliyorum|(?:no|without)\s+experience|not\s+(?:known|used))\b"
        if re.match(rf"{listing}\s*(?:(?:ile|konusunda|hakkinda)\s+)?{denial}", after):
            continue
        if _negative_list_prefix(before):
            continue
        yield match


def _usage_context(text, match):
    before=text[max(0,match.start()-240):match.start()]
    after=text[match.end():match.end()+240]
    context=_CONTEXT_BOUNDARY.split(before)[-1]+match.group()+_CONTEXT_BOUNDARY.split(after)[0]
    # A wrapped connector can introduce the technology on the next line. Do
    # not let an unrelated next project sentence upgrade a preceding skill list.
    line_start=text.rfind("\n",0,match.start())
    if line_start>=0 and not text[line_start+1:match.start()].strip():
        previous=text[max(0,text.rfind("\n",0,line_start)+1):line_start][-240:]
        if re.search(r"\b(?:using|with|in|ile)\s*$",previous):context=previous+" "+context
    objects=[*_USAGE_OBJECT.finditer(context),*_BUSINESS_OBJECT.finditer(context)]
    for action in [*_USAGE_VERB.finditer(context),*_BUSINESS_VERB.finditer(context)]:
        # A word like 'design' must not act as both the action and work object.
        if _affirmative_action(context,action) and any(obj.end()<=action.start() or obj.start()>=action.end() for obj in objects):
            return True
    return False


def skill_needles(skill):
    aliases=next((aliases for name,aliases in SKILL_LEXICON if name==skill),())
    return tuple(dict.fromkeys((skill,*aliases)))


def _best_occurrence(text, skill):
    best=None
    for needle in skill_needles(skill):
        for match in positive_occurrences(text,fold(needle)):
            kind="usage" if _usage_context(text,match) else "mention"
            candidate={"source_skill":skill,"start":match.start(),"end":match.end(),"kind":kind,"credit":1.0 if kind=="usage" else MENTION_CREDIT,"path":[]}
            if best is None or candidate["credit"]>best["credit"]:
                best=candidate
            if kind=="usage":
                break
    return best


def _inference_path(source,target):
    pending=deque([[source]]);seen={source}
    while pending:
        path=pending.popleft()
        for implied in IMPLIES.get(path[-1],()):
            if implied==target:return [*path,implied]
            if implied not in seen:seen.add(implied);pending.append([*path,implied])
    return []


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
    support={}
    source_support={skill:_best_occurrence(folded_cv,skill) for skill in present}
    for skill in required:
        needles = skill_needles(skill)
        # An explicit denial of the target takes precedence over an inferred
        # relation (e.g. "FastAPI ... Python bilmiyorum").
        target_seen = any(_contains(folded_cv, fold(needle)) for needle in needles)
        evidence = source_support.get(skill) or _best_occurrence(folded_cv,skill)
        if (not target_seen or evidence) and skill in expanded:
            for source,source_evidence in source_support.items():
                path=_inference_path(source,skill)
                if path and source_evidence and (evidence is None or source_evidence["credit"]>evidence["credit"]):
                    evidence={**source_evidence,"path":path}
        if evidence:
            matched.append(skill)
            support[skill]=evidence
        else:
            missing.append(skill)

    return {"required": required, "present": present, "matched": matched, "missing": missing,"support":support}


def score_components(cv_text,description,required_skills):
    classification=match_required_skills(cv_text,required_skills)
    required=classification["required"]
    ratio=sum(item["credit"] for item in classification["support"].values())/len(required) if required else 0.0
    folded=fold(cv_text);excluded=set()
    # Denied/goal-only mentions must not raise the lexical component either.
    for skill in required:
        for needle in skill_needles(skill):
            pattern=_term_pattern(fold(needle))
            positive={(m.start(),m.end()) for m in positive_occurrences(folded,fold(needle))}
            for match in re.finditer(pattern,folded):
                if (match.start(),match.end()) not in positive:excluded.update(range(match.start(),match.end()))
    scoring_text="".join(" " if index in excluded else char for index,char in enumerate(folded)) if excluded else cv_text
    similarity=_semantic_score(f"{description}\n{' '.join(required)}",scoring_text)
    return classification,ratio,similarity


def match_cv(cv_text: str, description: str, required_skills: list[str]) -> dict:
    classification,skill_ratio,semantic = score_components(cv_text,description,required_skills)
    required, present = classification["required"], classification["present"]
    matched, missing = classification["matched"], classification["missing"]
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
    elif not missing:
        tone = "Aranan beceri adları CV metninde bulunuyor; kullanım anlatımı sınırlı olduğu için katkıları azaltıldı."
    else:
        tone = "Aranan yetkinliklerin önemli bir kısmı CV'de görünmüyor."

    gap = ", ".join(missing[:4]) if missing else "aranan tüm yetkinlikler için metinsel eşleşme bulundu"
    summary = tone if not required else (
        f"{tone} Aranan {len(required)} yetkinliğin {len(matched)} tanesi bulundu. "
        f"CV’de eşleşme bulunamayan gereksinimler: {gap}." if missing else
        f"{tone} Aranan {len(required)} yetkinliğin {len(matched)} tanesi için metinsel eşleşme bulundu."
    )
    mentions=sum(item["kind"]=="mention" for item in classification["support"].values())
    if mentions:
        summary+=f" {mentions} eşleşme yalnızca beceri beyanıyla destekleniyor; kullanım anlatımı bulunmadığı için bu eşleşmeler yarım katkıyla hesaplandı."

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
