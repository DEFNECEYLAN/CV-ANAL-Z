from io import BytesIO
from zipfile import ZipFile
from pathlib import Path
import re
import unicodedata


SECTION_KEYS = (
    ("deneyim", ("deneyim", "deneyimler", "iş deneyimi", "iş deneyimleri", "is deneyimi", "work experience", "professional experience", "experience", "çalışma deneyimi")),
    ("egitim", ("eğitim", "egitim", "eğitim bilgileri", "education", "öğrenim", "ogrenim")),
    ("projeler", ("proje", "projects", "projeler", "kişisel projeler", "personal projects")),
    ("yetenekler", ("yetenek", "yetenekler", "beceri", "beceriler", "skills", "technical skills", "teknik yetkinlikler", "yetkinlikler", "teknolojiler", "competencies")),
)


def _word_blocks(container):
    """Keep paragraph/table order, including nested and merged table cells."""
    from docx.text.paragraph import Paragraph
    for block in container.iter_inner_content():
        if isinstance(block, Paragraph):
            yield block.text
        else:
            seen = set()
            for row in block.rows:
                for cell in row.cells:
                    if cell._tc not in seen:
                        seen.add(cell._tc)
                        yield from _word_blocks(cell)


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
        if reader.is_encrypted:
            raise ValueError("Şifreli PDF okunamaz. Şifresiz bir kopyasını yükleyin.")
        if len(reader.pages) > 30:
            raise ValueError("CV en fazla 30 sayfa olabilir.")
        pages = [(page.extract_text() or "") for page in reader.pages]
        text = "\n".join(pages)
    elif suffix == ".docx":
        from docx import Document
        document = Document(BytesIO(payload))
        blocks = list(_word_blocks(document))
        seen_parts = set()
        for section in document.sections:
            for part in (section.header, section.footer):
                if part.part not in seen_parts:
                    seen_parts.add(part.part)
                    blocks.extend(_word_blocks(part))
        text = "\n".join(blocks)
    elif suffix == ".txt":
        if payload.startswith((b"\xff\xfe", b"\xfe\xff")):
            text = payload.decode("utf-16")
        else:
            try:
                text = payload.decode("utf-8-sig")
            except UnicodeDecodeError:
                text = payload.decode("cp1254")
    else:
        raise ValueError("Yalnızca PDF, DOCX veya TXT özgeçmiş yüklenebilir.")

    if len(text) > 100000:
        raise ValueError("CV metni çok uzun.")
    text = unicodedata.normalize("NFC", text).replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\x00", " ").replace("\u00ad", "").replace("\u200b", "").replace("\xa0", " ").strip()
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
        lowered = re.sub(r"\s+", " ", line.casefold()).strip(" :–—-•\t")
        lowered = lowered.replace("\u0307", "")
        switched = False
        if len(line) < 48:
            for key, needles in SECTION_KEYS:
                if lowered in needles:
                    current = key
                    switched = True
                    break
        if not switched:
            sections[current].append(line)
    return {key: "\n".join(lines).strip() for key, lines in sections.items() if lines}
