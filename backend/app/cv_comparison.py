"""Read-only comparisons grounded in a single job snapshot."""
from .matcher import match_cv
from .explanation import explain_cv
from .cv_library import document_text


def analyze_document(doc, basis):
    text = document_text(doc)
    result = match_cv(text, basis["description"], basis["skills"])
    return {**result, "cv_id": doc.id, "cv_title": doc.title,
            "cv_filename": doc.filename, "job_id": basis["id"], "job_basis": basis,
            "explanation": explain_cv(text, basis["description"], basis["skills"], result)}


def evidence_key(entry):
    evidence = entry["evidence"]
    # Moving an identical sentence to another line is not a wording change.
    return ([evidence.get(k) for k in ("before", "match", "after", "source_skill")] if evidence else None,
            entry["inference_path"])


def compare_documents(documents, basis):
    left, right = [analyze_document(doc, basis) for doc in documents]
    skills = []
    for first, second in zip(left["explanation"]["skills"], right["explanation"]["skills"], strict=True):
        a, b = first["status"], second["status"]
        if a == "missing" and b != "missing": change = "new_match"
        elif a != "missing" and b == "missing": change = "removed_match"
        elif a == "inferred" and b == "direct": change = "became_direct"
        elif a == "direct" and b == "inferred": change = "became_inferred"
        elif evidence_key(first) != evidence_key(second): change = "evidence_changed"
        else: change = "unchanged"
        skills.append({"skill": first["skill"], "left": first, "right": second, "change": change})
    lscore, rscore = left["explanation"]["scoring"], right["explanation"]["scoring"]
    return {"job_basis": basis, "results": [left, right], "skills": skills,
            "differences": {"score_delta": right["score"] - left["score"],
                            "skill_contribution_delta": round(rscore["skill_contribution"] - lscore["skill_contribution"], 2),
                            "text_contribution_delta": round(rscore["text_contribution"] - lscore["text_contribution"], 2)}}
