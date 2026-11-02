import json
from pathlib import Path
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:8000"


def call(path, method="GET", data=None, headers=None, raw=False):
    body = None if data is None else json.dumps(data).encode()
    req = Request(BASE + path, data=body, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    for key, value in (headers or {}).items():
        req.add_header(key, value)
    with urlopen(req) as response:
        payload = response.read()
    return payload if raw else json.loads(payload)


login = call("/auth/login", "POST", {"email": "ik@irmap.local", "password": "demo123"})
headers = {"Authorization": f"Bearer {login['token']}"}
jobs = call("/jobs")
apps = call("/applications", headers=headers)
print("JOBS", [(job["title"], job["application_count"]) for job in jobs])
for item in apps:
    print(item["full_name"], item["job_title"], item["score"], "eksik:", ", ".join(item["missing_skills"]))

pdf = call("/samples/ornek-cv.pdf", raw=True)
print("PDF", len(pdf))

boundary = "----irmap"
filename = "ornek-cv.pdf"
parts = [
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"job_id\"\r\n\r\n{jobs[0]['id']}\r\n",
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"full_name\"\r\n\r\nDeneme Aday\r\n",
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"email\"\r\n\r\ndeneme@ornek.com\r\n",
    (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"cv\"; filename=\"{filename}\"\r\n"
        "Content-Type: application/pdf\r\n\r\n"
    ).encode()
    + pdf
    + f"\r\n--{boundary}--\r\n".encode(),
]
body = b"".join(part if isinstance(part, bytes) else part.encode() for part in parts)
req = Request(BASE + "/applications", data=body, method="POST")
req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
with urlopen(req) as response:
    uploaded = json.loads(response.read())
print("UPLOAD", uploaded["score"], uploaded["matched_skills"], uploaded["missing_skills"])
