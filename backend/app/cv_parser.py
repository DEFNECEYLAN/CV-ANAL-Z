from io import BytesIO
from pathlib import Path

from docx import Document
from pypdf import PdfReader

SECTION_KEYS = (
    ("deneyim", ("deneyim", "iş deneyimi", "is deneyimi", "work experience", "experience", "çalışma")),
    ("egitim", ("eğitim", "egitim", "education", "öğrenim", "ogrenim", "üniversite")),
    ("projeler", ("proje", "projects", "projeler")),
    ("yetenekler", ("yetenek", "beceri", "skills", "teknoloji", "competenc")),
)


def extract_text(filename: str, payload: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        reader = PdfReader(BytesIO(payload))
        pages = [(page.extract_text() or "") for page in reader.pages]
        text = "\n".join(pages)
    elif suffix == ".docx":
        document = Document(BytesIO(payload))
        text = "\n".join(p.text for p in document.paragraphs)
    elif suffix == ".txt":
        text = payload.decode("utf-8", errors="ignore")
    else:
        raise ValueError("Yalnızca PDF, DOCX veya TXT özgeçmiş yüklenebilir.")

    text = text.replace("\x00", " ").strip()
    if len(text) < 40:
        raise ValueError("Dosyadan yeterli metin çıkmadı. Taranmış görüntü PDF'leri bu sürümde okunamaz.")
    return text


def split_sections(text: str) -> dict[str, str]:
    sections = {"genel": [], "deneyim": [], "egitim": [], "projeler": [], "yetenekler": []}
    current = "genel"
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        lowered = line.casefold()
        switched = False
        if len(line) < 48:
            for key, needles in SECTION_KEYS:
                if any(needle in lowered for needle in needles):
                    current = key
                    switched = True
                    break
        if not switched:
            sections[current].append(line)
    return {key: "\n".join(lines).strip() for key, lines in sections.items() if lines}
