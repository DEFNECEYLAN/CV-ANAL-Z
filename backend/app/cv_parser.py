from io import BytesIO
from zipfile import ZipFile
from pathlib import Path


SECTION_KEYS = (
    ("deneyim", ("deneyim", "iş deneyimi", "is deneyimi", "work experience", "experience", "çalışma")),
    ("egitim", ("eğitim", "egitim", "education", "öğrenim", "ogrenim", "üniversite")),
    ("projeler", ("proje", "projects", "projeler")),
    ("yetenekler", ("yetenek", "beceri", "skills", "teknoloji", "competenc")),
)


def extract_text(filename: str, payload: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if not payload:
        raise ValueError("Dosya boş.")
    if suffix == ".pdf" and not payload.startswith(b"%PDF-"):
        raise ValueError("Geçersiz PDF.")
    if suffix == ".docx":
        with ZipFile(BytesIO(payload)) as archive:
            entries = archive.infolist()
            if len(entries) > 1000 or sum(i.file_size for i in entries) > 20 * 1024 * 1024:
                raise ValueError("Belge açılım sınırını aşıyor.")
            if "word/document.xml" not in archive.namelist():
                raise ValueError("Geçersiz Word belgesi.")
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(BytesIO(payload))
        if len(reader.pages) > 30:
            raise ValueError("CV en fazla 30 sayfa olabilir.")
        pages = [(page.extract_text() or "") for page in reader.pages]
        text = "\n".join(pages)
    elif suffix == ".docx":
        from docx import Document
        document = Document(BytesIO(payload))
        text = "\n".join(p.text for p in document.paragraphs)
    elif suffix == ".txt":
        text = payload.decode("utf-8", errors="ignore")
    else:
        raise ValueError("Yalnızca PDF, DOCX veya TXT özgeçmiş yüklenebilir.")

    if len(text) > 100000:
        raise ValueError("CV metni çok uzun.")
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
