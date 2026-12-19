"""Consistent Turkish person-name casing, without rewriting historical records."""
import unicodedata
import re


def person_name(value: str) -> str:
    value = unicodedata.normalize("NFC", " ".join(value.split())).replace("i\u0307", "i").replace("İ\u0307", "İ")
    # Provisioned HR identities may contain the department acronym.
    return "".join(piece if piece == "İK" else _title_part(piece) for piece in re.split(r"(\bİK\b)", value))


def _title_part(value: str) -> str:
    text = value.translate(str.maketrans({"I": "ı", "İ": "i"})).lower()
    result = []
    initial = True
    for char in text:
        if char.isalpha():
            result.append(char.translate(str.maketrans({"i": "İ", "ı": "I"})).upper() if initial else char)
            initial = False
        else:
            result.append(char)
            if not unicodedata.category(char).startswith("M"):
                initial = True
    return "".join(result)
