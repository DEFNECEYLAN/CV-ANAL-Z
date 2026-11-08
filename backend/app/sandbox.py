import sqlite3

def _blocked(total: int, message: str) -> dict:
    return {"ok": False, "passed": 0, "total": total, "output": message}


def run_python(code: str, tests: list[str]) -> dict:
    return _blocked(len(tests), "Kod çalıştırma için yalıtılmış değerlendirme servisi gerekli. İK incelemesi bekleniyor.")

def run_javascript(code: str, tests: list[str]) -> dict:
    return _blocked(len(tests), "Kod çalıştırma için yalıtılmış değerlendirme servisi gerekli. İK incelemesi bekleniyor.")


def run_sql(query: str, setup: list[str], expected: list[list]) -> dict:
    text = " ".join(query.strip().split()).rstrip(";")
    folded = text.casefold()
    if (
        not folded.startswith("select ")
        or ";" in query
        or "--" in text
        or "/*" in text
        or any(word in folded for word in ("attach", "pragma", "insert", "update", "delete", "drop", "alter", "create"))
    ):
        return _blocked(1, "Yalnızca tek bir SELECT yazılabilir.")
    if len(query) > 4000:
        return _blocked(1, "Sorgu çok uzun.")
    connection = sqlite3.connect(":memory:")
    import time
    deadline = time.monotonic() + 1
    connection.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
    try:
        for statement in setup:
            connection.execute(statement)
        rows = [list(row) for row in connection.execute(text).fetchmany(1001)]
    except sqlite3.Error as exc:
        return _blocked(1, str(exc)[:180])
    finally:
        connection.close()
    ok = rows == expected
    return {"ok": ok, "passed": 1 if ok else 0, "total": 1, "output": "" if ok else f"Gelen satır: {rows[:4]}"}
