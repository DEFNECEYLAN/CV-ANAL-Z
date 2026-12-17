from app.explanation import explain_cv
from app.matcher import match_cv
from app.gap import build_gap


def explain(text, skills, description="Backend services"):
    return explain_cv(text, description, skills, match_cv(text, description, skills))


def test_direct_inferred_and_missing_have_real_evidence():
    text = "Deneyim\nFastAPI ile servisler geliştirdim.\nSQL sorgularını iyileştirdim."
    report = explain(text, ["FastAPI", "Python", "SQL", "Docker"])
    rows = {entry["skill"]: entry for entry in report["skills"]}
    assert (report["direct_count"],report["inferred_count"],report["missing_count"]) == (2,1,1)
    assert rows["FastAPI"]["evidence"]["line"] == 2
    assert rows["FastAPI"]["evidence"]["match"] == "FastAPI"
    assert rows["Python"]["status"] == "inferred"
    assert rows["Python"]["inference_path"] == ["FastAPI","Python"]
    assert rows["Python"]["evidence"]["match"] == "FastAPI"
    assert rows["Docker"]["status"] == "missing"
    assert rows["Docker"]["evidence"] is None
    assert report["scoring"]["skill_contribution"] == 52.5
    assert report["scoring"]["matches_saved_score"]


def test_unicode_aliases_word_boundaries_and_exact_quote():
    text = "Özet\n🚀 İLETİŞİM ve ekip deneyimi; GitHub kullanıyorum.\nJavaScript projeleri."
    report=explain(text,["iletişim","git","Java"])
    rows={e["skill"]:e for e in report["skills"]}
    assert rows["İletişim"]["evidence"]["match"] == "İLETİŞİM"
    quote=rows["İletişim"]["evidence"]
    assert quote["before"] + quote["match"] + quote["after"] == text.splitlines()[1]
    assert rows["Git"]["evidence"]["match"] == "GitHub"
    assert rows["Java"]["status"] == "missing"


def test_custom_skills_and_long_excerpt_are_grounded():
    text = "x " * 300 + "SAP ABAP" + " y" * 300
    report=explain(text,["SAP ABAP","sap abap"])
    # Unknown skill labels retain their existing canonicalization semantics.
    for row in report["skills"]:
        evidence=row["evidence"]
        assert evidence["match"] == "SAP ABAP"
        assert len(evidence["before"] + evidence["after"]) <= 254
        assert evidence["before"].startswith("…")
        assert evidence["after"].endswith("…")


def test_legacy_scores_remain_unchanged_and_empty_requirements_are_safe():
    saved={"score":99,"skill_score":99,"semantic_score":99}
    report=explain_cv("FastAPI development", "Backend", ["Python"], saved)
    assert report["scoring"]["saved_score"] == 99
    assert not report["scoring"]["matches_saved_score"]
    assert saved == {"score":99,"skill_score":99,"semantic_score":99}
    empty=explain("",[])
    assert empty["required_count"] == 0
    assert empty["skills"] == []
    assert empty["scoring"]["current_score"] == 0


def test_gap_matches_scoring_with_aliases_and_indirect_skills():
    text="FastAPI ve PostgreSQL ile uygulama geliştirdim."
    gap=build_gap(text,["python","postgres","Docker"],"Junior")
    assert gap["technical_matched"] == ["Python","PostgreSQL"]
    assert [i["skill"] for i in gap["technical_missing"]] == ["Docker"]
    assert "sahip olmadığını göstermez" in gap["narrative"]


def test_multi_hop_inference_is_explicit():
    row=explain("Next.js ile API geliştirdim.",["JavaScript"])["skills"][0]
    assert row["inference_path"] == ["Next.js","React","JavaScript"]
    assert row["evidence"]["match"] == "Next.js"
