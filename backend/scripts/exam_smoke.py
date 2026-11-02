import json
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8000"


def call(path, method="GET", data=None, token=None):
    body = None if data is None else json.dumps(data).encode()
    req = Request(BASE + path, data=body, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urlopen(req) as response:
        return json.loads(response.read().decode())


login = call("/auth/login", "POST", {"email": "ik@irmap.local", "password": "demo123"})
token = login["token"]
app = call("/applications/3", token=token)
gap = app["gap"]
print("GAP", gap["narrative"])
print("TEKNIK", [item["skill"] for item in gap["technical_missing"]])
print("SOSYAL", [item["skill"] for item in gap["social_missing"]])

exam = call("/applications/3/exam", "POST", {}, token)
print("EXAM", exam["id"], [(q["kind"], q["skill"]) for q in exam["questions"]])
started = call(f"/exams/{exam['id']}/start", "POST", {})
call(f"/exams/{exam['id']}/tab", "POST", {})
answers = []
for question in started["questions"]:
    if question["kind"] == "mcq":
        body = "0"
    elif question["kind"] == "code" and question["language"] == "python":
        body = "def ciftler(sayilar):\n    return [n for n in sayilar if n % 2 == 0]\n"
    elif question["kind"] == "code" and question["language"] == "javascript":
        body = "function cozum(sayilar) {\n  return sayilar.filter((n) => n % 2 === 0);\n}\n"
    elif question["kind"] == "code" and question["language"] == "sql":
        body = "SELECT ad FROM calisan WHERE departman = 'Muhendislik' ORDER BY maas DESC"
    elif question["kind"] == "scenario":
        body = "Saygılı bir geri bildirim veririm, somut bir örnek gösteririm ve birlikte çözüm ararım."
    else:
        body = f"{question['skill']} için küçük bir örnek hazırlarım ve sonucu ölçerim."
    answers.append({"question_id": question["id"], "body": body})

result = call(f"/exams/{exam['id']}/submit", "POST", {"answers": answers})
print("SCORE", result["score"], "TABS", result["tab_switches"])
for question in result["questions"]:
    print(question["kind"], question["awarded"], question["feedback"][:120])

fresh = call("/applications/3", token=token)
print("COMPOSITE", fresh["composite_score"], "EXAM", fresh["exam_score"], "STAGE", fresh["stage"])
