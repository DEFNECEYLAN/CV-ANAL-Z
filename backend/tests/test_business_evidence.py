import json
from pathlib import Path

import pytest
from app.matcher import match_cv
from app.explanation import explain_cv

CASE=json.loads((Path(__file__).parent/"fixtures/cv_marketing_audit.json").read_text(encoding="utf-8"))


def test_same_marketing_cv_from_live_audit_has_usage_evidence_for_all_five_skills():
    result=match_cv(CASE["text"],CASE["description"],CASE["skills"])
    report=explain_cv(CASE["text"],CASE["description"],CASE["skills"],result)
    assert result["matched_skills"]==CASE["skills"]
    assert result["skill_score"]==100
    assert report["scoring"]["usage_count"]==5
    assert all(row["credit"]==1 for row in report["skills"])
    assert report["scoring"]["matches_saved_score"]


@pytest.mark.parametrize("skill,text",[
    ("CRM","CRM ile müşteri taleplerini çözdüm."),
    ("Excel","Excel ile fatura mutabakatı yaptım."),
    ("ERP","ERP ile sevkiyat süreçlerini planladım."),
    ("Aday Takibi","Aday Takibi ile işe alım görüşmelerini gerçekleştirdim."),
    ("Figma","Figma ile görsel tasarımlar hazırladım."),
    ("Google Ads","Managed advertising campaigns using Google Ads."),
    ("Google Analytics","Reported campaign results with Google Analytics."),
])
def test_business_actions_and_work_objects_support_usage(skill,text):
    assert match_cv(text,skill,[skill])["skill_score"]==100


@pytest.mark.parametrize("text",[
    "SEO, Google Analytics, Google Ads, İçerik Pazarlaması, Excel",
    "EXPERIENCE\nSEO campaigns, Google Analytics reporting, Google Ads management, İçerik Pazarlaması, Excel",
])
def test_business_skill_lists_are_still_half_credit(text):
    assert match_cv(text,"",CASE["skills"])["skill_score"]==50


@pytest.mark.parametrize("skill,text",[
    ("SEO","SEO ile kampanya yönetmedim."),
    ("SEO","SEO ile web sitesi geliştirmedim."),
    ("SEO","SEO kampanyalarını optimize etmedim."),
    ("SEO","SEO kampanyalarını optimize etmek istiyorum."),
    ("SEO","SEO kampanyaları yönetmek istiyorum."),
    ("SEO","I never managed SEO campaigns."),
    ("SEO","I want to optimize campaigns using SEO."),
    ("Figma","Figma design"),
    ("SEO","SEO kampanya hazırlama"),
    ("SEO","SEO kampanya kullanımı"),
    ("Google Ads","Google Ads kampanya yönetimi"),
])
def test_negative_learning_and_noun_only_contexts_are_not_full_usage(skill,text):
    assert match_cv(text,"",[skill])["skill_score"]<=50


def test_business_denial_list_and_later_positive_work_stay_separate():
    text="I have no experience with SEO, Google Analytics or Google Ads.\nExcel ile fatura mutabakatı yaptım."
    result=match_cv(text,"",["SEO","Google Analytics","Google Ads","Excel"])
    assert result["matched_skills"]==["Excel"]
    assert result["skill_score"]==25
