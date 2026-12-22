"""python3 check-guide.py <repo root> [criterion]: reads the farmer's guide and the repo's docs."""
import pathlib, re, subprocess, sys
root = pathlib.Path(sys.argv[1]); only = sys.argv[2:]; failed = 0
guide = (root / "pocs/fjosopptakeren/kameraoppsett.md").read_text()
CARD = r"minnekort|memory card|\bSD[- ]?(card|kort)\b|\bkort(et)?\b(?! p)"
def check(k, what, ok, saw=""):
    global failed
    if only and k not in only: return
    failed += not ok
    print("ok  " if ok else "FAIL", k, what, "" if ok else saw)
hits = [l for l in guide.splitlines() if re.search(CARD, l, re.I)]
check("1", "the guide names no memory card", not hits, hits)
nums = [int(n) for n in re.findall(r"^## (\d+)\.", guide, re.M)]
check("1", "sections are numbered 1 to 4", nums == [1, 2, 3, 4], nums)
advice = re.findall(r"^Si fra til familie og avløsere.*$", guide, re.M)
check("2", "family and relief workers are told, about pictures only",
      advice == ["Si fra til familie og avløsere at kameraet tar bilder."], advice)
files = subprocess.run(["git", "-C", root, "ls-files", "*.md", "*.py", "*.sh", "*.toml", "*.ts", "*.tsx", "*.html"],
                       capture_output=True, text=True, check=True).stdout.split()
stale = []
for f in files:
    text = (root / f).read_text()
    if f.endswith("kameraoppsett.md") or not re.search(r"memory card|minnekort", text, re.I): continue
    if f.startswith("docs/adr/"):
        if not re.search(r"memory\s+card", text.partition("## Changed later")[2]): stale.append(f)
    elif not re.search(r"no\s+memory\s+card", text): stale.append(f)
check("3", "no other file relies on the card; an ADR that did says Changed later", not stale, stale)
refs = {int(n) for m in re.findall(r"steg (\d+(?: og \d+)*)", guide) for n in m.split(" og ")}
gone = sorted(r for r in refs if r not in {1, 2, 3})
check("4", "every «steg N» points at a set-up step that exists", not gone, gone)
video = [l for l in guide.splitlines() if re.search(r"video", l, re.I) and "Settings → Video" not in l and "video bruker vi ikke" not in l]
check("4", "no step refers to video", not video, video)
sys.exit(bool(failed))
