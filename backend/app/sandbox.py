import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile

PYTHON_BANNED = (
    "import",
    "__",
    "open(",
    "exec(",
    "eval(",
    "compile(",
    "breakpoint(",
    "input(",
    "globals(",
    "locals(",
    "getattr(",
    "setattr(",
    "delattr(",
    "os.",
    "sys.",
    "subprocess",
    "socket",
    "shutil",
    "pathlib",
    "ctypes",
    "pickle",
    "exit(",
    "systemexit",
)

JS_BANNED = (
    "require",
    "import",
    "process",
    "global",
    "eval",
    "child_process",
    "fs",
    "net",
    "http",
    "vm",
    "worker",
    "fetch(",
    "xmlhttprequest",
    "webassembly",
)


def _blocked(total: int, message: str) -> dict:
    return {"ok": False, "passed": 0, "total": total, "output": message}


def _contains_any(source: str, banned: tuple[str, ...]) -> bool:
    folded = source.casefold()
    return any(token in folded for token in banned)


def run_python(code: str, tests: list[str]) -> dict:
    if len(code) > 4000 or _contains_any(code, PYTHON_BANNED):
        return _blocked(len(tests), "Dış kütüphane, dosya ve sistem çağrıları bu sınavda kapalı.")
    passed = 0
    notes: list[str] = []
    for test in tests:
        script = f"{code}\n{test}\nprint('IRMAP_OK')\n"
        try:
            with tempfile.TemporaryDirectory() as folder:
                env = os.environ.copy()
                env["PYTHONIOENCODING"] = "utf-8"
                env["PYTHONSAFEPATH"] = "1"
                completed = subprocess.run(
                    [sys.executable, "-I", "-c", script],
                    cwd=folder,
                    capture_output=True,
                    text=True,
                    timeout=3,
                    env=env,
                )
        except subprocess.TimeoutExpired:
            notes.append("Süre doldu.")
            continue
        if completed.returncode == 0 and "IRMAP_OK" in completed.stdout:
            passed += 1
        else:
            notes.append((completed.stderr or completed.stdout or "Test geçmedi.").strip()[:180])
    return {"ok": passed == len(tests) and bool(tests), "passed": passed, "total": len(tests), "output": " | ".join(notes[:2])}


def run_javascript(code: str, tests: list[str]) -> dict:
    node = shutil.which("node")
    if not node:
        return _blocked(len(tests), "Node.js bulunamadı.")
    if "function cozum" not in code.casefold():
        return _blocked(len(tests), "Çözüm function cozum ile başlamalı.")
    if len(code) > 4000 or _contains_any(code, JS_BANNED):
        return _blocked(len(tests), "Dış modül ve ağ çağrıları bu sınavda kapalı.")
    passed = 0
    notes: list[str] = []
    for test in tests:
        script = f"{code}\n{test}\nconsole.log('IRMAP_OK')\n"
        try:
            with tempfile.TemporaryDirectory() as folder:
                completed = subprocess.run(
                    [node, "--disallow-code-generation-from-strings", "-e", script],
                    cwd=folder,
                    capture_output=True,
                    text=True,
                    timeout=3,
                )
        except subprocess.TimeoutExpired:
            notes.append("Süre doldu.")
            continue
        if completed.returncode == 0 and "IRMAP_OK" in completed.stdout:
            passed += 1
        else:
            notes.append((completed.stderr or completed.stdout or "Test geçmedi.").strip()[:180])
    return {"ok": passed == len(tests) and bool(tests), "passed": passed, "total": len(tests), "output": " | ".join(notes[:2])}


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
    connection = sqlite3.connect(":memory:")
    try:
        for statement in setup:
            connection.execute(statement)
        rows = [list(row) for row in connection.execute(text).fetchall()]
    except sqlite3.Error as exc:
        return _blocked(1, str(exc)[:180])
    finally:
        connection.close()
    ok = rows == expected
    return {"ok": ok, "passed": 1 if ok else 0, "total": 1, "output": "" if ok else f"Gelen satır: {rows[:4]}"}
