"""Ground explanations in extracted CV text, preserving stored scores."""
from collections import deque

from .matcher import SKILL_LEXICON, IMPLIES, fold, match_cv, match_required_skills, _semantic_score, positive_occurrences, scoring_weights


def _needles(skill):
    aliases = next((aliases for name, aliases in SKILL_LEXICON if name == skill), ())
    return tuple(dict.fromkeys((skill, *aliases)))


def _evidence(text: str, skill: str, folded: str, mapping: list[int]) -> dict | None:
    # Search the full extracted text first, as the scoring algorithm does.
    # Map normalized positions back to original Unicode characters. This keeps
    # excerpts exact with Turkish casing, combining accents and emoji.
    match = next((match for n in _needles(skill) for match in positive_occurrences(folded, fold(n))), None)
    if match is None or not mapping:
        return None
    start, end = mapping[match.start()], mapping[match.end() - 1] + 1
    line_start = text.rfind("\n", 0, start) + 1
    line_end = text.find("\n", end)
    if line_end < 0:
        line_end = len(text)
    left, right = max(line_start, start - 100), min(line_end, end + 150)
    return {
        "line": text.count("\n", 0, start) + 1,
        "before": ("…" if left > line_start else "") + text[left:start],
        "match": text[start:end],
        "after": text[end:right] + ("…" if right < line_end else ""),
        "source_skill": skill,
    }


def _inference_path(source: str, target: str) -> list[str]:
    pending = deque([[source]])
    seen = {source}
    while pending:
        path = pending.popleft()
        for implied in IMPLIES.get(path[-1], ()):
            if implied == target:
                return [*path, implied]
            if implied not in seen:
                seen.add(implied)
                pending.append([*path, implied])
    return []


def explain_cv(text: str, description: str, required: list[str], saved: dict) -> dict:
    classification = match_required_skills(text, required)
    required = classification["required"]
    entries = []
    folded = fold(text)
    mapping = []
    for index, char in enumerate(text):
        mapping.extend([index] * len(fold(char)))
    for skill in required:
        evidence = _evidence(text, skill, folded, mapping) if skill in classification["matched"] else None
        path = []
        status = "direct" if evidence else "missing"
        if not evidence and skill in classification["matched"]:
            for source in classification["present"]:
                path = _inference_path(source, skill)
                if path:
                    evidence = _evidence(text, source, folded, mapping)
                    status = "inferred"
                    break
        entries.append({"skill": skill, "status": status, "evidence": evidence, "inference_path": path})

    current = match_cv(text, description, required)
    skill_ratio = len(classification["matched"]) / len(required) if required else 0.0
    similarity = _semantic_score(f"{description}\n{' '.join(required)}", text)
    consistent = all(current[key] == saved.get(key) for key in ("score", "skill_score", "semantic_score"))
    skill_weight, text_weight = scoring_weights(required)
    return {
        "method": "cv-text-match-v2",
        "required_count": len(required),
        "direct_count": sum(e["status"] == "direct" for e in entries),
        "inferred_count": sum(e["status"] == "inferred" for e in entries),
        "missing_count": sum(e["status"] == "missing" for e in entries),
        "skills": entries,
        "scoring": {
            "skill_weight": int(skill_weight * 100), "text_weight": int(text_weight * 100),
            "skill_value": round(skill_ratio * 100, 2),
            "text_value": round(similarity * 100, 2),
            "skill_contribution": round(skill_ratio * skill_weight * 100, 2),
            "text_contribution": round(similarity * text_weight * 100, 2),
            "current_score": current["score"],
            "saved_score": saved["score"],
            "matches_saved_score": consistent,
        },
    }
