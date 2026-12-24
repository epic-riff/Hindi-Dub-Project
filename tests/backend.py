"""Run against a local test server with no OAuth token. Downloads models on first use."""

import os
import time
import requests

url = os.getenv("URL", "http://localhost:8090") + "/api/"
client = requests.Session()
client.headers.update({"x-immersion": "1"})
assert client.get(url + "captions?video=M7lc1UVf-VE").status_code == 403
res = client.post(
    url + "translate", json={"word": "घर", "sentence": "मैं घर जा रहा हूँ।"}
)
print(res.json())
assert "home" in res.json()["english"].lower()
with open("public/0.mp4", "rb") as f:
    key = client.post(url + "speech?size=small", data=f).json()["key"]
for _ in range(600):
    job = client.get(url + "jobs/" + key).json()
    if job["status"] in ("done", "error"):
        break
    time.sleep(1)
print(job)
assert job["status"] == "done"
assert all(c["end"] > c["start"] >= 0 for c in job["cues"])
assert any("आज" in c["text"] for c in job["cues"])
