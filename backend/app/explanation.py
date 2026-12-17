"""Ground explanations in extracted CV text, preserving stored scores."""
from .matcher import fold, match_cv, score_components, scoring_weights, MENTION_CREDIT


def _evidence(text, support, mapping):
    start, end = mapping[support["start"]], mapping[support["end"] - 1] + 1
    line_start = text.rfind("\n", 0, start) + 1
    line_end = text.find("\n", end)
    if line_end < 0: line_end = len(text)
    left, right = max(line_start, start - 100), min(line_end, end + 150)
    return {"line": text.count("\n", 0, start) + 1,
            "before": ("…" if left > line_start else "") + text[left:start],
            "match": text[start:end],
            "after": text[end:right] + ("…" if right < line_end else ""),
            "source_skill": support["source_skill"]}


def explain_cv(text: str, description: str, required: list[str], saved: dict) -> dict:
    classification, skill_ratio, similarity = score_components(text, description, required)
    required = classification["required"]
    entries = []
    mapping = []
    for index, char in enumerate(text):
        mapping.extend([index] * len(fold(char)))
    for skill in required:
        support=classification["support"].get(skill)
        evidence=_evidence(text,support,mapping) if support else None
        path=support["path"] if support else []
        status="inferred" if path else "direct" if evidence else "missing"
        entries.append({"skill":skill,"status":status,"evidence":evidence,"inference_path":path,
                        "support_kind":support["kind"] if support else "missing",
                        "credit":support["credit"] if support else 0})

    current = match_cv(text, description, required)
    consistent = all(current[key] == saved.get(key) for key in ("score", "skill_score", "semantic_score"))
    skill_weight, text_weight = scoring_weights(required)
    return {
        "method": "cv-text-match-v3",
        "required_count": len(required),
        "direct_count": sum(e["status"] == "direct" for e in entries),
        "inferred_count": sum(e["status"] == "inferred" for e in entries),
        "missing_count": sum(e["status"] == "missing" for e in entries),
        "skills": entries,
        "scoring": {
            "skill_weight": int(skill_weight * 100), "text_weight": int(text_weight * 100),
            "skill_value": round(skill_ratio * 100, 2),
            "mention_credit": MENTION_CREDIT,
            "usage_count": sum(e["support_kind"]=="usage" for e in entries),
            "mention_count": sum(e["support_kind"]=="mention" for e in entries),
            "text_value": round(similarity * 100, 2),
            "skill_contribution": round(skill_ratio * skill_weight * 100, 2),
            "text_contribution": round(similarity * text_weight * 100, 2),
            "current_score": current["score"],
            "saved_score": saved["score"],
            "matches_saved_score": consistent,
        },
    }
