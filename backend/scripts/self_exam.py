import json
from urllib.request import Request, urlopen

body = json.dumps({"full_name": "Ayse Test", "email": "ayse@ornek.com"}).encode()
req = Request("http://127.0.0.1:8000/jobs/2/exam", data=body, method="POST")
req.add_header("Content-Type", "application/json")
with urlopen(req) as response:
    paper = json.loads(response.read().decode())
print(paper["id"], paper["self_test"], paper["job_title"], paper["candidate"])
print([(q["kind"], q["skill"], q["prompt"][:60]) for q in paper["questions"]])
