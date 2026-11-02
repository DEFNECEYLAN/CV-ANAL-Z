import json
from difflib import SequenceMatcher

from sqlalchemy.orm import Session

from .matcher import fold
from .models import ExamAnswer, ExamQuestion
from .sandbox import run_javascript, run_python, run_sql


def _others(db: Session, question: ExamQuestion, body: str) -> float:
    folded = " ".join(body.casefold().split())
    if len(folded) < 40 or question.kind not in ("open", "scenario"):
        return 0.0
    rows = (
        db.query(ExamAnswer)
        .join(ExamQuestion)
        .filter(ExamQuestion.prompt == question.prompt, ExamAnswer.question_id != question.id)
        .all()
    )
    best = 0.0
    for row in rows:
        other = " ".join(row.body.casefold().split())
        if len(other) < 40:
            continue
        best = max(best, SequenceMatcher(None, folded, other).ratio())
    return round(best, 2)


def grade(question: ExamQuestion, body: str, db: Session) -> tuple[float, str, float, int]:
    text = body.strip()
    similarity = _others(db, question, text)
    flagged = int(similarity >= 0.82)
    if question.kind == "mcq":
        correct = text == (question.answer_key or "")
        score = float(question.points if correct else 0)
        feedback = "Doğru seçenek." if correct else "Seçenek anahtarla uyuşmuyor."
        return score, feedback, similarity, flagged
    if question.kind in ("open", "scenario"):
        if len(text) < 20:
            return 0.0, "Yanıt çok kısa.", similarity, flagged
        keywords = json.loads(question.answer_key or "[]")
        folded = fold(text)
        hits = [word for word in keywords if fold(word) in folded]
        ratio = (len(hits) / len(keywords)) if keywords else 0
        score = round(question.points * ratio, 1)
        feedback = f"{len(hits)}/{len(keywords)} beklenen kavram bulundu."
        if flagged:
            feedback += " Başka bir yanıtla yüksek benzerlik var."
        return score, feedback, similarity, flagged
    secret = json.loads(question.answer_key or "{}")
    language = secret.get("language")
    if language == "python":
        result = run_python(text, secret.get("tests", []))
    elif language == "javascript":
        result = run_javascript(text, secret.get("tests", []))
    elif language == "sql":
        result = run_sql(text, secret.get("setup", []), secret.get("expected", []))
    else:
        return 0.0, "Bu sorunun çalıştırıcısı yok.", similarity, flagged
    ratio = (result["passed"] / result["total"]) if result["total"] else 0
    score = round(question.points * ratio, 1)
    feedback = f"{result['passed']}/{result['total']} test geçti."
    if result["output"]:
        feedback += " " + result["output"]
    return score, feedback, similarity, flagged
