"""Checks kameraoppsett.md against the SD4 manual. Usage: check-guide.py <guide.md> <manual.txt from pdftotext -layout>"""
import re, sys
guide = open(sys.argv[1]).read()
manual = re.sub(r"\s+", " ", open(sys.argv[2]).read()).lower()
# Labels that exist only in the manual's pictures, read by eye, with the PDF page.
PICTURES = {"device-side human detection": 9, "set detection area": 58, "detection switch": 58, "send email": 58,
            "record": 58, "go to preset position": 65, "start-up option": 65, "all": 58, "on": 58, "manual snap quality": 54,
            "5s": 58, "+": 37, "\u2212": 36}
# The left menu of Device Settings and the pages under it, from the same pictures.
MENU = {"network": ["ftp"], "video": ["snapshot"], "detector": ["motion detection"], "ptz": ["ptz parameters"], "system": ["reboot"]}
bad = []
def need(criterion, ok, what):
    if not ok: bad.append(f"criterion {criterion}: {what}")
def before(a, b): return a in guide and b in guide and guide.index(a) < guide.index(b)
flat = re.sub(r"\s+", " ", guide)

need(1, "Foscam SD4" in guide and "FI9926P" not in guide, "is not for the SD4")
need(1, "Ingen av stegene er prøvd på et ekte SD4" in flat, "does not say that nothing is tried")
for section in re.split(r"(?m)^## (?=\d)", guide)[1:]:
    section = section.split("\n## ")[0].split("\n", 1)[1]
    for item in re.findall(r"(?ms)^\d+\. .*?(?=^\d+\. |\n\n|\Z)", section):
        need(1, "[manual]" in item or "[oss]" in item, f"unmarked step: {item[:50]!r}")
need(2, before("Kameraet kan se etter mennesker **eller**", "Enable timing to capture")
     and before("trykk på\n   **Motion detection** under", "Enable timing to capture"), "human detection is not off before the snapshot step")
for word in ("Hele bingen skal synes", "trykk **+**", "**Go to preset position**", "Ikke start **Cruise**"):
    need(3, word in guide, f"position step lacks {word!r}")
for every, day, month in re.findall(r"\| \**(\d+)\. sekund\** \| \**(\d+) GB\** \| \**(\d+) GB", guide):
    real = 86400 / int(every) * 350e3 / 1e9
    need(4, round(real) == int(day) and int(month) == 30 * int(day), f"{every} s: {real:.1f} GB a day, the table says {day}")
need(4, "**15. sekund**" in guide and "**Capture interval**: `15`" in guide, "15 seconds is not the recommendation")
need(4, "Dette er et anslag" in guide, "does not say estimate")

# Criterion 5: each English menu name in bold. Norwegian bold is prose.
NORWEGIAN = re.compile(r"[æøåÆØÅ]|^(Foscam SD4|\d GB|servernavn|brukernavn|passord|eller|manual|oss|2 GB|15\. sekund|60 GB|\[manual\]|\[oss\])|Vi spør|Ingen av|I Foscam|Dette er")
for bold in re.findall(r"\*\*(.+?)\*\*", flat):
    bold = bold.removeprefix("På PC-en: ").rstrip(":")
    if NORWEGIAN.search(bold): continue
    path = bold.lower().split(" → ")
    if len(path) > 1:
        need(5, path[0] == "device settings" and path[-1] in MENU.get(path[1], []), f"{bold!r} is not a path in the manual's menu")
    for name in bold.split(" → "):
        known = name.lower() in PICTURES or re.search(r"(?<!\w)" + re.escape(name.lower()) + r"(?!\w)", manual)
        need(5, known, f"{name!r} is not in the manual")
print("\n".join(bad) or "ok: all five criteria"); sys.exit(bool(bad))
