"""Generate instrumental tracks with the sunoapi.org API for every JSON spec in specs/.

Usage: SUNO_API_KEY=... python3 generate.py [spec-name ...]
Skips specs whose tracks already exist in out/. Writes out/<spec>-<n>.mp3 and a .json record per track.
"""
import json, os, sys, time, urllib.request, urllib.error

BASE = "https://api.sunoapi.org/api/v1"
D = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get("SUNO_API_KEY") or sys.exit("set SUNO_API_KEY")
H = {"Authorization": "Bearer " + KEY, "Content-Type": "application/json", "User-Agent": "kinfall-music/1"}


def call(path, body=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body else None, headers=H, method="POST" if body else "GET")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            res = json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code} on {path}: {e.read().decode()[:300]}")
    if res.get("code") != 200:
        sys.exit(f"API error on {path}: {json.dumps(res)[:300]}")
    return res["data"]


def main():
    os.makedirs(f"{D}/out", exist_ok=True)
    names = sys.argv[1:] or sorted(f[:-5] for f in os.listdir(f"{D}/specs") if f.endswith(".json"))
    todo = [n for n in names if not os.path.exists(f"{D}/out/{n}-1.mp3")]
    before = call("/generate/credit")
    print(f"credits before: {before}; specs to generate: {todo}", flush=True)
    tasks = {}
    for n in todo:
        spec = json.load(open(f"{D}/specs/{n}.json"))
        body = {"customMode": True, "instrumental": True, "model": spec.get("model", "V6"), "title": spec["title"], "style": spec["style"], "callBackUrl": "https://example.invalid/kinfall-callback"}
        tasks[n] = (call("/generate", body)["taskId"], body)
        print(f"submitted {n}", flush=True)
    deadline = time.time() + 900
    while tasks and time.time() < deadline:
        time.sleep(15)
        for n, (tid, body) in list(tasks.items()):
            info = call(f"/generate/record-info?taskId={tid}")
            status = info.get("status")
            if status == "SUCCESS":
                for i, t in enumerate(info["response"]["sunoData"], 1):
                    out = f"{D}/out/{n}-{i}.mp3"
                    urllib.request.urlretrieve(t["audio_url"], out)
                    json.dump({"spec": f"specs/{n}.json", "model": body["model"], "title": t.get("title"), "duration": t.get("duration"), "date": time.strftime("%Y-%m-%d"), "provider": "sunoapi.org"}, open(out + ".json", "w"), indent=2)
                    print(f"saved {n}-{i} ({round(t.get('duration') or 0)} s)", flush=True)
                del tasks[n]
            elif status and status.endswith(("FAILED", "ERROR", "EXCEPTION")):
                print(f"FAILED {n}: {status} {info.get('errorMessage')}", flush=True)
                del tasks[n]
    for n in tasks:
        print(f"TIMEOUT {n}", flush=True)
    after = call("/generate/credit")
    print(f"credits after: {after} (used {before - after})", flush=True)


main()
