"""Synthetic regression cases: parsing loss, false evidence and score limits."""
from io import BytesIO
from types import SimpleNamespace

import pytest
from docx import Document
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
from pypdf import PdfReader, PdfWriter

from app.cv_parser import extract_text, split_sections
from app.matcher import match_cv, match_required_skills, _semantic_score
from app.explanation import explain_cv
from app.cv_comparison import analyze_document


def word_bytes(document):
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def test_word_tables_nested_cells_headers_and_order_are_preserved():
    doc = Document()
    doc.add_paragraph("Deneyim")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0,0).merge(table.cell(0,1)).text = "Python ile kurumsal servis geliştirdim."
    table.cell(1,0).text = "SQL sorgularını iyileştirdim."
    table.cell(1,1).add_table(rows=1,cols=1).cell(0,0).text = "Docker ile dağıtım yaptım."
    doc.add_paragraph("Eğitim")
    doc.add_paragraph("Bilgisayar mühendisliği lisans mezunuyum.")
    doc.sections[0].header.paragraphs[0].text = "CV sahibi ve iletişim bilgileri"
    text = extract_text("cv.docx", word_bytes(doc))
    assert text.count("Python ile") == 1
    assert text.index("Python") < text.index("SQL") < text.index("Docker") < text.index("Eğitim")
    assert "iletişim bilgileri" in text
    assert match_required_skills(text,["Python","SQL","Docker"])["missing"] == []


def test_short_sentences_containing_section_words_do_not_disappear():
    text = "Deneyim:\nPython ile proje geliştirdim.\nSQL deneyimim üç yıl.\nEĞİTİM\nÜniversite kulübünde çalıştım.\nProjeler\nDocker ile test ortamı kurdum."
    sections = split_sections(text)
    assert sections["deneyim"] == "Python ile proje geliştirdim.\nSQL deneyimim üç yıl."
    assert sections["egitim"] == "Üniversite kulübünde çalıştım."
    assert sections["projeler"] == "Docker ile test ortamı kurdum."


@pytest.mark.parametrize("encoding", ["utf-8-sig","utf-16","cp1254"])
def test_turkish_text_encodings_do_not_silently_drop_characters(encoding):
    text = "İş deneyimi\nİletişim ve takım çalışması. Python ile servis geliştirdim."
    assert extract_text("cv.txt",text.encode(encoding)) == text


def test_pdf_extracts_both_columns_and_rejects_encrypted_or_image_only_files():
    pdf = PdfWriter();page=pdf.add_blank_page(width=595,height=842)
    font=DictionaryObject({NameObject("/Type"):NameObject("/Font"),NameObject("/Subtype"):NameObject("/Type1"),NameObject("/BaseFont"):NameObject("/Helvetica")})
    page[NameObject("/Resources")]=DictionaryObject({NameObject("/Font"):DictionaryObject({NameObject("/F1"):pdf._add_object(font)})})
    content=DecodedStreamObject();content.set_data(b"BT /F1 12 Tf 28 780 Td (Python API development and PostgreSQL optimization.) Tj ET BT /F1 12 Tf 340 725 Td (Docker deployment and Git workflows.) Tj ET")
    page[NameObject("/Contents")]=pdf._add_object(content)
    buffer=BytesIO();pdf.write(buffer);payload=buffer.getvalue()
    assert match_required_skills(extract_text("cv.pdf",payload),["Python","PostgreSQL","Docker","Git"])["missing"] == []
    writer = PdfWriter();writer.append(PdfReader(BytesIO(payload)));writer.encrypt("secret")
    output = BytesIO();writer.write(output)
    with pytest.raises(ValueError,match="Şifreli"):
        extract_text("locked.pdf",output.getvalue())
    blank=PdfWriter();blank.add_blank_page(width=595,height=842)
    buffer=BytesIO();blank.write(buffer)
    with pytest.raises(ValueError,match="yeterli metin"):
        extract_text("scan.pdf",buffer.getvalue())


@pytest.mark.parametrize("text,skill", [
    ("NotNode.jsExtra", "Node.js"), ("Node.jsx", "Node.js"),
    ("MySAP ABAPExtra", "SAP ABAP"), ("C++", "C"),
    ("JavaScript", "Java"), ("restoration", "REST"),
])
def test_technology_and_phrase_boundaries_reject_substrings(text,skill):
    result = match_cv(text,"",[skill])
    assert result["matched_skills"] == []
    report=explain_cv(text,"",[skill],result)
    assert report["skills"][0]["evidence"] is None


@pytest.mark.parametrize("text,skills", [
    ("Docker bilmiyorum.",["Docker"]),
    ("Python ve Docker deneyimim yok.",["Python","Docker"]),
    ("Docker konusunda deneyimim bulunmuyor.",["Docker"]),
    ("Docker öğrenmek istiyorum.",["Docker"]),
    ("I have no experience with Docker.",["Docker"]),
    ("I do not know Docker.",["Docker"]),
    ("I plan to learn Docker.",["Docker"]),
    ("FastAPI kullanıyorum. Python bilmiyorum.",["Python"]),
])
def test_explicit_denials_or_goals_are_not_positive_evidence(text,skills):
    result=match_cv(text,"",skills)
    assert result["matched_skills"] == []
    assert result["missing_skills"] == skills
    report=explain_cv(text,"",skills,result)
    assert all(row["status"]=="missing" and row["evidence"] is None for row in report["skills"])


def test_evidence_selects_actual_positive_occurrence_and_keeps_other_skills():
    text="Docker bilmiyorum ama Python ile servis geliştirdim.\nDocker ile sonraki projemi yayına aldım."
    result=match_cv(text,"",["Docker","Python"])
    assert result["matched_skills"] == ["Docker","Python"]
    report=explain_cv(text,"",["Docker","Python"],result)
    assert report["skills"][0]["evidence"]["line"] == 2
    assert report["skills"][0]["evidence"]["match"] == "Docker"


def test_frameworks_do_not_prove_optional_languages_or_protocols():
    assert match_required_skills("Next.js",["TypeScript"])["matched"] == []
    assert match_required_skills("NestJS",["TypeScript"])["matched"] == []
    assert match_required_skills("FastAPI",["REST"])["matched"] == []
    assert match_required_skills(".NET",["C#"])["matched"] == []
    assert match_required_skills("C# ve C++",["C#","C++"])["missing"] == []


def test_custom_requirements_deduplicate_and_phrases_span_whitespace():
    text="SAP   ABAP geliştirme ve Power\nBI raporlama."
    result=match_required_skills(text,["SAP ABAP","sap abap","POWER BI"])
    assert result["required"] == ["SAP ABAP","Power BI"]
    assert result["missing"] == []


def test_no_requirements_uses_only_text_and_reports_its_limitation():
    text="Python backend developer"
    result=match_cv(text,text,[])
    report=explain_cv(text,text,[],result)
    assert result["score"] == 100
    assert "yalnızca metin" in result["summary"]
    assert report["scoring"]["skill_weight"] == 0
    assert report["scoring"]["text_weight"] == 100
    assert report["scoring"]["matches_saved_score"]
    assert match_cv("", "", [])["score"] == 0


def test_similarity_normalizes_turkish_and_limits_keyword_repetition():
    assert _semantic_score("İLETİŞİM TAKIM ÇALIŞMASI", "iletişim takım çalışması") == pytest.approx(1)
    original=match_cv("Python SQL ile servis geliştirdim.","Python SQL geliştirici",["Python","SQL"])
    stuffed=match_cv("Python SQL ile servis geliştirdim. "+"Python SQL "*100,"Python SQL geliştirici",["Python","SQL"])
    assert abs(stuffed["score"]-original["score"]) <= 3


def test_reanalysis_reads_original_library_document_without_rewriting_history():
    book=Document();book.add_table(rows=1,cols=1).cell(0,0).text="Python ve SQL ile kurumsal servis geliştirme deneyimi."
    doc=SimpleNamespace(id=1,title="CV",filename="cv.docx",content=word_bytes(book),extracted_text="Eski okuyucunun eksik önbelleği.")
    result=analyze_document(doc,{"id":1,"description":"Python SQL", "skills":["Python","SQL"]})
    assert result["missing_skills"] == []
    assert doc.extracted_text == "Eski okuyucunun eksik önbelleği."
    assert result["explanation"]["scoring"]["matches_saved_score"]
