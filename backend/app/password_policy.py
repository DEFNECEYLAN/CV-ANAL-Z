"""Rules for newly chosen passwords; existing login credentials remain valid."""
import unicodedata

def validate_new_password(value: str) -> str:
    rules = [
        (12 <= len(value) <= 128, "Şifreniz en az 12 karakter olmalı ve 128 karakteri aşmamalı."),
        (any(unicodedata.category(char) == "Ll" for char in value), "Şifreniz en az bir küçük harf içermeli."),
        (any(unicodedata.category(char) == "Lu" for char in value), "Şifreniz en az bir büyük harf içermeli."),
        (any(unicodedata.category(char) == "Nd" for char in value), "Şifreniz en az bir rakam içermeli."),
        (any(unicodedata.category(char).startswith(("P", "S")) for char in value), "Şifreniz en az bir özel karakter içermeli."),
    ]
    for passed, message in rules:
        if not passed:
            raise ValueError(message)
    return value
