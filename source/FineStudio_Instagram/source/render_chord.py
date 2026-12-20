#!/usr/bin/env python3
"""Render "Chord of the Day" posts listed in chord_days.json.

  python3 render_chord.py            every day in chord_days.json
  python3 render_chord.py 3 4        only No.3 and No.4
  options: --slides=1,2  (only those slides)   --keep  (don't touch existing caption.txt)

A day is { "no": 3, "root": "G", "suffix": "major" } plus optional "shapes": [1, 4, 7] (the app's voicing
numbers, "4 / 22") and "count": 5 (shapes to pick when "shapes" is absent). root/suffix are the folder
and file name under assets/data/chords (sharps only: "C#", "F#"; suffix "major", "minor", "maj7", "m7", ...).
Writes ../daily_chord/<no>_<name>/<no>_<name>_<slide>.png (1080x1440) and caption.txt.
"""
import json, os, re, subprocess, sys, tempfile, urllib.parse
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "daily_chord")
W, H, SCALE = 1080, 1440, 2

days = json.load(open(os.path.join(HERE, "chord_days.json")))
picked = [int(a) for a in sys.argv[1:] if not a.startswith("--")]
if picked:
    days = [d for d in days if d["no"] in picked]
only = None
for a in sys.argv[1:]:
    if a.startswith("--slides="):
        only = [int(s) for s in a.split("=", 1)[1].split(",")]
tmp = tempfile.mkdtemp(dir=os.environ.get("SCRATCH"))


def url(d, slide):
    q = {"root": d["root"], "suffix": d["suffix"], "no": d["no"], "slide": slide}
    if d.get("shapes"):
        q["shapes"] = ",".join(str(n) for n in d["shapes"])
    if d.get("count"):
        q["count"] = d["count"]
    return f"file://{HERE}/chord.html?{urllib.parse.urlencode(q)}"


def shoot(jobs):
    jp = os.path.join(tmp, f"jobs_{len(os.listdir(tmp))}.json")
    json.dump(jobs, open(jp, "w"))
    subprocess.run(["node", os.path.join(HERE, "shoot.mjs"), jp], check=True, stdout=subprocess.DEVNULL)


def hashtag(name):
    return "#" + re.sub(r"[^0-9A-Za-z]", "", name.replace("#", "sharp").replace("/", "over"))


def ordinal(n):
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def where(s):
    return "the open position" if s["openPos"] else f"the {ordinal(s['lo'])} fret"


KEYCAPS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"]


def caption(d, m):
    n = len(m["shapes"])
    lines = [
        f"Chord of the Day #{d['no']:03d}: {m['name']} 🎸",
        f"{n} ways to play {m['fullName']}, from {where(m['shapes'][0])} up to {where(m['shapes'][-1])}. Swipe 👉",
        "",
        f"Notes: {' '.join(t['note'] for t in m['tones'])} ({' '.join('R' if t['degree'] == '1' else t['degree'] for t in m['tones'])})",
        "",
    ]
    for i, s in enumerate(m["shapes"]):
        lines.append(f"{KEYCAPS[i]} {s['title']}: {s['tab']}")
    lines += [
        "",
        f"🔖 Save it for practice. All {m['total']} voicings are in Fine Studio (App Store & Google Play).",
        "",
        f"#chordoftheday #guitarchords {hashtag(m['name'])} #guitarlesson #learnguitar #FineStudio",
    ]
    text = "\n".join(lines)
    if len(text) >= 500:
        print(f"  ! caption is {len(text)} characters (limit 500)")
    return text


# Pass 1: the cover of every day, which also reports the shapes it picked (and so the slide count).
first = []
for d in days:
    first.append({"url": url(d, 1), "width": W, "height": H, "scale": SCALE,
                  "out": os.path.join(tmp, f"{d['no']}_1.png"), "meta": os.path.join(tmp, f"{d['no']}.json")})
shoot(first)
rest, metas = [], {}
for d in days:
    r = json.load(open(os.path.join(tmp, f"{d['no']}.json")))
    if r["error"]:
        sys.exit(f"No.{d['no']} {d['root']}{d['suffix']}: {r['error']}")
    m = metas[d["no"]] = json.loads(r["meta"])
    for s in range(2, m["slides"] + 1):
        rest.append({"url": url(d, s), "width": W, "height": H, "scale": SCALE, "out": os.path.join(tmp, f"{d['no']}_{s}.png")})
if rest:
    shoot([j for j in rest if only is None or int(j["out"].rsplit("_", 1)[1][:-4]) in only])

for d in days:
    m = metas[d["no"]]
    slug = f"{d['no']:03d}_{m['name'].replace('/', '-')}"
    folder = os.path.join(OUT, slug)
    os.makedirs(folder, exist_ok=True)
    for s in range(1, m["slides"] + 1):
        if only and s not in only:
            continue
        src = os.path.join(tmp, f"{d['no']}_{s}.png")
        Image.open(src).convert("RGB").resize((W, H), Image.LANCZOS).save(os.path.join(folder, f"{slug}_{s}.png"), optimize=True)
    cap = os.path.join(folder, "caption.txt")
    if "--keep" not in sys.argv or not os.path.exists(cap):
        text = caption(d, m)
        open(cap, "w").write(text + "\n")
    shapes = ", ".join(f"#{s['number']} {s['tab']}" for s in m["shapes"])
    print(f"{slug}: {m['slides']} slides, shapes {shapes}, caption {len(open(cap).read().rstrip())} chars")
