import pytest
from app.exam_gen import generate_questions


@pytest.mark.parametrize("missing",[[],["SQL"],["Python","SQL"]])
def test_only_genuinely_missing_skills_get_a_missing_evidence_prompt(missing):
    questions=generate_questions("Backend Geliştirici","Junior",["Python","SQL"],missing)
    opened=next(q for q in questions if q["kind"]=="open")
    assert ("kanıt bulunamadı" in opened["prompt"])==(opened["skill"] in missing)
    assert "eksik görünüyor" not in opened["prompt"]


def test_all_matched_cv_has_neutral_experience_question():
    question=next(q for q in generate_questions("Backend Geliştirici","Junior",["Python","SQL"],[]) if q["kind"]=="open")
    assert question["skill"]=="SQL"
    assert "eksik" not in question["prompt"]
    assert "bir iş örneğiyle anlat" in question["prompt"]


@pytest.mark.parametrize("title,skills",[
    ("Dijital Pazarlama Uzmanı",["SEO","Google Ads"]),
    ("Finans ve Muhasebe Uzmanı",["Excel","Mutabakat"]),
    ("İnsan Kaynakları Asistanı",["İşe Alım","Aday Takibi"]),
    ("Backend Geliştirici",["Python","SQL"]),
])
def test_teamwork_scenario_does_not_assume_every_job_involves_code_review(title,skills):
    scenario=next(q for q in generate_questions(title,"Mid",skills,[]) if q["kind"]=="scenario")
    assert title in scenario["prompt"]
    assert "kod incelemesinde" not in scenario["prompt"]
    assert "geri bildirim" in scenario["prompt"]
    assert scenario["points"]==25


def test_self_test_does_not_claim_missing_cv_evidence():
    opened=next(q for q in generate_questions("Uzman","Junior",["SEO"],["SEO"],self_test=True) if q["kind"]=="open")
    assert "kanıt bulunamadı" not in opened["prompt"]
