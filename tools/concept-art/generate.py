"""Generate concept art variants for every prompt in prompts/. Usage: OPENAI_API_KEY=... python3 generate.py <model> <usd cap> [name filter]. The optional filter keeps only the prompts whose name contains it. Skips images that already exist in out/."""
import base64, glob, json, os, sys, time, threading, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed
D=os.path.dirname(os.path.abspath(__file__)); MODEL=sys.argv[1]; CAP=float(sys.argv[2]); VARIANTS=3
os.makedirs(f"{D}/out",exist_ok=True)
K=os.environ.get("OPENAI_API_KEY") or sys.exit("set OPENAI_API_KEY")
H={"Authorization":"Bearer "+K,"Content-Type":"application/json"}
STYLE=open(f"{D}/style.txt").read(); lock=threading.Lock(); spent=[0.0]; done=[0]
def cost(u): return (u.get("output_tokens",0)*30+u.get("input_tokens",0)*8)/1e6  # shortcut: aggregator rates, refine with official pricing
ONLY=sys.argv[3] if len(sys.argv)>3 else ""
jobs=[(os.path.basename(p)[:-4],v) for p in sorted(glob.glob(f"{D}/prompts/*.txt")) if ONLY in os.path.basename(p) for v in range(1,VARIANTS+1)]
def run(name,v):
    out=f"{D}/out/{name}-v{v}.png"
    if os.path.exists(out): return f"skip {name}-v{v}"
    with lock:
        if spent[0]>=CAP: return f"cap reached, skipped {name}-v{v}"
    body={"model":MODEL,"prompt":STYLE+"\n\n"+open(f"{D}/prompts/{name}.txt").read(),"size":"1024x1536" if "faction" in name else ("1024x1024" if "icon" in name else "1536x1024"),"quality":"high","n":1}
    req=urllib.request.Request("https://api.openai.com/v1/images/generations",data=json.dumps(body).encode(),headers=H,method="POST")
    t0=time.time()
    try:
        with urllib.request.urlopen(req,timeout=600) as r: res=json.load(r)
    except urllib.error.HTTPError as e: return f"ERROR {name}-v{v}: HTTP {e.code} {e.read().decode()[:200]}"
    open(out,"wb").write(base64.b64decode(res["data"][0]["b64_json"]))
    u=res.get("usage") or {}; c=cost(u)
    json.dump({"model":MODEL,"size":body["size"],"quality":"high","date":time.strftime("%Y-%m-%d"),"prompt":f"prompts/{name}.txt","usage":u,"usd_estimate":round(c,4)},open(out+".json","w"),indent=2)
    with lock:
        spent[0]+=c; done[0]+=1
        return f"[{done[0]}/{len(jobs)}] {name}-v{v} {round(time.time()-t0)}s ${c:.3f} total ${spent[0]:.2f}"
print(f"{len(jobs)} images, model {MODEL}, cap ${CAP}",flush=True)
with ThreadPoolExecutor(4) as ex:
    for f in as_completed([ex.submit(run,n,v) for n,v in jobs]): print(f.result(),flush=True)
def manifest():
    # Keep the records of images that are not in out/ here (the full set lives in the release zip).
    try: kept={r["file"]:r for r in json.load(open(f"{D}/manifest.json"))}
    except (OSError, ValueError): kept={}
    rows=[]
    for m in sorted(glob.glob(f"{D}/out/*.png.json")):
        r=json.load(open(m)); u=r.get("usage") or {}
        rows.append({"file":os.path.basename(m)[:-5],"model":r["model"],"size":r["size"],"quality":r["quality"],"date":r["date"],"prompt":r["prompt"],"output_tokens":u.get("output_tokens",0),"usd_estimate":r["usd_estimate"]})
    names={r["file"] for r in rows}
    rows=sorted([*rows,*(r for f,r in kept.items() if f not in names)],key=lambda r:r["file"])
    # Tab indent and a final newline: the format Biome checks in CI.
    open(f"{D}/manifest.json","w").write(json.dumps(rows,indent="\t",ensure_ascii=False)+"\n")
manifest()
print(f"DONE total ${spent[0]:.2f}, manifest.json rebuilt",flush=True)
