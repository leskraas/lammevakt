"""Paid-shaped runs against the tests' fake Claude on loopback (no network in this namespace,
made-up key), then every table cell against that run's own report.md, and the flip sections
against what main's compare.py prints for the same two runs."""
import contextlib, csv, io, json, os, random, re, shutil, subprocess, sys, threading
from http.server import ThreadingHTTPServer
from itertools import combinations
from pathlib import Path
from PIL import Image
from picture_test import claude, compare
from picture_test.__main__ import main
from tests.test_claude import FakeClaude, MADE_UP_KEY, message, error, HAIKU, SONNET

Q = Path(sys.argv[1]); D = Q / "paid"; shutil.rmtree(D, ignore_errors=True); (D / "pictures").mkdir(parents=True)
random.seed(75)
rows = []
for i in range(60):
    clip = str(i // 3 + 1) if i < 36 else ""
    lamb = random.choice(["yes", "no", "no", ""]) if i % 11 else ""
    rows.append([f"{i}.jpg", random.choice(["calm ewe", "ewe with lamb", "person"]), clip, str(i % 3 + 1) if clip and not (i % 3 == 2 and i < 12) else ("" if not clip or i < 12 else str(i % 3 + 1)),
                 "judge", lamb, random.choice(["upright", "lying", "changing", ""]), random.choice(["yes", "no", "no", ""])])
    Image.new("RGB", (280, 280), (i * 4, 0, 0)).save(D / "pictures" / f"{i}.jpg")
with open(D / "answers.csv", "w", newline="") as f:
    csv.writer(f).writerows([["picture","kind","clip","order","part","lamb","posture","pawing"], *rows])

def varied():
    r = random.random()
    if r < .05: return message({"posture":"upright","pawing":"no","lamb":"no","without_lamb":"no"}, stop_reason="refusal")
    if r < .09: return message("not json")
    lamb = random.choice(["yes","no","no","cannot tell"])
    g = {"posture": random.choice(["upright","lying","changing","cannot tell"]), "pawing": random.choice(["yes","no","cannot tell"])}
    return g, lamb

class Varied(FakeClaude):
    def do_POST(self):
        if self.server.fixed is None:
            body = self.rfile.read(int(self.headers["Content-Length"]))
            turned = b"without_lamb" in body
            a = varied()
            if isinstance(a[0], dict):
                g, lamb = a
                g["without_lamb" if turned else "lamb"] = lamb
                a = message(g, tokens=(random.randint(500, 3000), random.randint(50, 900)))
            data = json.dumps(a[1]).encode()
            self.send_response(a[0]); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(data))); self.end_headers(); self.wfile.write(data)
        else:
            self.server.answers = [self.server.fixed]; super().do_POST()

fake = ThreadingHTTPServer(("127.0.0.1", 0), Varied); fake.asked = []; fake.fixed = None
threading.Thread(target=fake.serve_forever, daemon=True).start()
env = {"PATH": os.environ["PATH"], "NO_PROXY": "127.0.0.1", claude.KEY: MADE_UP_KEY, "ANTHROPIC_BASE_URL": f"http://127.0.0.1:{fake.server_port}"}

def run(label, model, *options, fixed=None):
    fake.fixed = fixed
    before = set(D.glob("runs/*"))
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        os.environ.clear(); os.environ.update(env)
        try: main([str(a) for a in (D/"pictures", D/"answers.csv", model, "--part", "judge", "--runs", D/"runs", "--real", *options)])
        except SystemExit: pass
    (folder,) = set(D.glob("runs/*")) - before
    return label, folder

runs = [
    run("haiku plain", HAIKU), run("haiku turned", HAIKU, "--wording", "turned"),
    run("sonnet plain", SONNET), run("sonnet turned", SONNET, "--wording", "turned"),
    run("haiku in a row plain", HAIKU, "--in-a-row"), run("haiku in a row turned", HAIKU, "--in-a-row", "--wording", "turned"),
    run("stopped by limit", SONNET, "--limit", "3", "--questions-a-minute", "2", "--weeks-a-season", "3", fixed=message({"posture":"lying","pawing":"yes","lamb":"yes"}, tokens=(100000, 20000))),
    run("stopped by limit, turned", SONNET, "--limit", "2", "--wording", "turned", "--questions-a-minute", "2", "--weeks-a-season", "3", fixed=message({"posture":"upright","pawing":"no","without_lamb":"yes"}, tokens=(100000, 20000))),
    run("all calls fail", HAIKU, fixed=error(500)),
    run("key refused at once", HAIKU, fixed=error(401)),
]

def section(text, title):
    m = re.search(rf"^## {title}\n(.*?)(?=^## |\Z)", text, re.M | re.S); return m.group(1)
def first(pattern, text):
    m = re.search(pattern, text, re.M); return m.group(1) if m else None

problems, checked = [], 0
def table_for(group):
    out = io.StringIO()
    with contextlib.redirect_stdout(out): compare.main([str(f) for _, f in group])
    return out.getvalue()
full = table_for(runs)
lines = [l for l in full.splitlines() if l.startswith("| ")]
head = [c.strip() for c in lines[0].strip("|").split("|")]
table_rows = [dict(zip(head, [c.strip() for c in l.strip("|").split("|")])) for l in lines[2:2+len(runs)]]
for (label, folder), cells in zip(runs, table_rows):
    rep = (folder / "report.md").read_text()
    model, outcome = re.match(r"# (\S+) on the part `judge`: (.*)", rep).groups()
    exp = {"Model": model, "Outcome": outcome,
           "Wording": "turned" if "turned round" in rep else "plain",
           "Lambs found": first(r"^\| yes \| (.*) \|$", section(rep, "Lamb")),
           "Posture right": first(r"^- Right in all: (.*)$", section(rep, "Posture")),
           "Pawing seen": first(r"^\| yes \| (.*) \|$", section(rep, "Pawing")),
           "Pawing claimed where there was none": first(r"^- Claimed where there was none: (.*)$", section(rep, "Pawing"))}
    season = first(r"^- Per season, one camera, .*: (\$[\d.]+)$", rep)
    exp["Cost per season"] = season or ("not known" if "## Cost" in rep else "nothing paid")
    fa = section(rep, "False alarms")
    night = first(r"^- Per night, at .* a night: (.*?)(?: \(95 % sure\))?$", fa)
    if night is None:
        exp["False alarms per night"] = re.search(r"No answer about a (\w+) without", fa) and f"no answer about a {re.search(r'No answer about a (\w+) without', fa).group(1)} without a lamb"
    else:
        a, b = re.search(r"^- In all: (?:(\d+) of (\d+)|none)", fa, re.M).groups()
        exp["False alarms per night"] = f"{night} ({a} of {b})"
    saved = json.loads((folder / "answers.json").read_text())
    sizes = sorted({len(r["pictures"]) for r in saved["pictures"] if not r.get("first_alone")})
    exp["Pictures per question"] = "-".join(map(str, sizes)) or "none asked"
    for k, v in exp.items():
        checked += 1
        if cells[k] != v: problems.append((label, k, "table", cells[k], "report", v))
print(full)
print("runs:", [f"{i}: {l}" for i, (l, _) in enumerate(runs, 1)])
print(f"cells checked against report.md (Pictures per question against answers.json, the report does not state it): {checked}; differences: {len(problems)}")
for p in problems: print("  DIFF", p)

# flips: branch against main, pair by pair
def flips_part(text):
    lines = text.splitlines()
    at = next((i for i, l in enumerate(lines) if "how often the lamb answer flipped" in l or l.startswith("| Pictures | Lamb answer") or l.startswith("| Clips | Lamb answer")), None)
    if at is None: return None
    while not lines[at].startswith("| "): at += 1
    return "\n".join(lines[at:]).strip()
pairs = same = 0
for one, two in combinations(runs[:8], 2):
    main_run = subprocess.run([sys.executable, "-m", "picture_test.compare", str(one[1]), str(two[1])], cwd=Q/"main/pocs/nytt-lam/picture-test", capture_output=True, text=True)
    branch = table_for([one, two])
    old, new = flips_part(main_run.stdout), flips_part(branch)
    if old is None and new is None: continue
    pairs += 1
    ok = old == new
    same += ok
    print(f"\n== flips {one[0]!r} vs {two[0]!r}: main exit {main_run.returncode}, {'identical to main' if ok else 'DIFFERENT from main'}")
    if new: print(new[:new.find('Flipped:') if 'Flipped:' in new else len(new)].strip())
    if not ok: print("MAIN:", old or main_run.stderr, "\nBRANCH:", new)
print(f"\npairs with a flip section: {pairs}, identical to main: {same}")
