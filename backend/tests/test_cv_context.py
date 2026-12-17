"""Scope and evidence regressions, including adversarial cases beyond the live set."""
import pytest
import json
from pathlib import Path
from app.matcher import match_cv
from app.explanation import explain_cv

REQUIRED=["Python","FastAPI","SQL","Docker","Git","Pytest"]


@pytest.mark.parametrize("prefix",[
    "I have no experience with", "Without practical experience in",
    "I do not know", "I don't use", "I have not used", "I haven't used",
    "I never used", "I plan to learn", "I want to learn",
    "I do not have experience with", "I don’t have any experience in", "I am not experienced with",
])
def test_english_denial_and_learning_scope_cover_entire_list(prefix):
    text=prefix+" Python, FastAPI, SQL, Docker, Git or Pytest."
    result=match_cv(text,"Python FastAPI SQL Docker Git Pytest",REQUIRED)
    assert result["matched_skills"]==[]
    assert result["skill_score"]==0
    assert result["semantic_score"]==0
    report=explain_cv(text,"Python FastAPI SQL Docker Git Pytest",REQUIRED,result)
    assert report["missing_count"]==6
    assert all(row["evidence"] is None for row in report["skills"])


@pytest.mark.parametrize("text",[
    "I have no experience with Python, but I built a service using SQL.",
    "I have no experience with Python. I built a service using SQL.",
    "I have no experience with Python; I built a service using SQL.",
    "I have no experience with Python.\nPROJECTS\nBuilt a service using SQL.",
])
def test_denial_scope_stops_at_new_clause_and_preserves_positive_evidence(text):
    result=match_cv(text,"Python SQL",["Python","SQL"])
    assert result["matched_skills"]==["SQL"]
    report=explain_cv(text,"Python SQL",["Python","SQL"],result)
    assert report["skills"][1]["support_kind"]=="usage"


def test_multiword_punctuated_and_line_wrapped_negative_lists():
    skills=["Power BI","C#","C++","Node.js","SAP ABAP"]
    result=match_cv("No experience with Power BI, C#,\nC++, Node.js or SAP ABAP.","",skills)
    assert result["matched_skills"]==[]


def test_positive_later_mention_is_not_lost_after_a_denial():
    text="I have no experience with Python or Docker.\nBuilt an API service using Python."
    result=match_cv(text,"Python Docker",["Python","Docker"])
    assert result["matched_skills"]==["Python"]
    report=explain_cv(text,"Python Docker",["Python","Docker"],result)
    assert report["skills"][0]["evidence"]["line"]==2
    assert report["skills"][0]["credit"]==1


def test_keyword_list_receives_half_credit_without_claiming_missing_skills():
    text="SKILLS\nPython FastAPI SQL Docker Git Pytest"
    result=match_cv(text,text,REQUIRED)
    report=explain_cv(text,text,REQUIRED,result)
    assert result["matched_skills"]==REQUIRED
    assert result["skill_score"]==50
    assert report["scoring"]["mention_count"]==6
    assert report["scoring"]["usage_count"]==0
    assert all(row["credit"]==0.5 for row in report["skills"])
    assert result["score"]<=65  # 35 skill contribution + at most 30 text.
    assert "yarım katkı" in result["summary"]
    assert "önemli bir kısmı CV'de görünmüyor" not in result["summary"]


def test_repeated_keywords_and_headings_do_not_manufacture_usage():
    text="WORK EXPERIENCE\n"+"Python SQL Docker "*100
    result=match_cv(text,"Python SQL Docker",["Python","SQL","Docker"])
    assert result["skill_score"]==50


def test_usage_requires_both_action_and_work_object():
    for text in ["I know Python.","PROJECTS\nPython", "Python developed", "Python application"]:
        result=match_cv(text,"Python",["Python"])
        assert result["skill_score"]==50
    for text in ["Built an inventory service using Python.","Python ile raporlama projesi hazırladım."]:
        result=match_cv(text,"Python",["Python"])
        assert result["skill_score"]==100


def test_evidence_selects_usage_instead_of_earlier_keyword_list():
    text="SKILLS\nPython SQL\nPROJECTS\nBuilt a service using Python."
    result=match_cv(text,"Python SQL",["Python","SQL"])
    report=explain_cv(text,"Python SQL",["Python","SQL"],result)
    assert result["skill_score"]==75
    assert report["skills"][0]["evidence"]["line"]==4
    assert report["skills"][1]["credit"]==0.5
    assert report["scoring"]["skill_contribution"]==52.5
    assert report["scoring"]["matches_saved_score"]


def test_inference_uses_the_source_evidence_strength():
    for text,credit in [("SKILLS\nDjango",0.5),("Developed a business application using Django.",1)]:
        result=match_cv(text,"Python",["Python"])
        row=explain_cv(text,"Python",["Python"],result)["skills"][0]
        assert row["status"]=="inferred" and row["credit"]==credit
        assert row["evidence"]["match"]=="Django"


def test_unrelated_next_line_does_not_upgrade_a_skill_list():
    result=match_cv("Python\nBuilt an API service using SQL.","Python SQL",["Python","SQL"])
    report=explain_cv("Python\nBuilt an API service using SQL.","Python SQL",["Python","SQL"],result)
    assert [row["credit"] for row in report["skills"]]==[0.5,1]
    wrapped=match_cv("Developed an API service using\nPython.","Python",["Python"])
    assert wrapped["skill_score"]==100


def test_adding_a_weak_direct_mention_does_not_reduce_existing_usage_credit():
    original="Developed a business application using Django."
    before=match_cv(original,"Python",["Python"])
    after=match_cv(original+"\nSKILLS\nPython","Python",["Python"])
    assert before["skill_score"]==after["skill_score"]==100
    report=explain_cv(original+"\nSKILLS\nPython","Python",["Python"],after)
    assert report["skills"][0]["evidence"]["match"]=="Django"
    assert report["skills"][0]["support_kind"]=="usage"


PROFILES=json.loads((Path(__file__).parent/"fixtures/cv_context_profiles.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case",PROFILES["cases"],ids=lambda case:case["id"])
def test_frozen_live_profiles_preserve_expected_skills_and_explain_the_score(case):
    result=match_cv(case["text"],PROFILES["description"],PROFILES["required_skills"])
    assert result["matched_skills"]==case["expected_matches"]
    report=explain_cv(case["text"],PROFILES["description"],PROFILES["required_skills"],result)
    assert report["scoring"]["matches_saved_score"]
    for row in report["skills"]:
        assert bool(row["evidence"])==(row["skill"] in case["expected_matches"])


def test_frozen_profile_ranking_separates_keywords_from_usage():
    scores={case["id"]:match_cv(case["text"],PROFILES["description"],PROFILES["required_skills"])["score"] for case in PROFILES["cases"]}
    assert scores["strong"]>scores["related"]>scores["partial"]>scores["unrelated"]
    assert scores["strong"]-scores["keywords"]>=20
    assert scores["english-denial"]<=10
