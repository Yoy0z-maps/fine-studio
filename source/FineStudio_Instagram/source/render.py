#!/usr/bin/env python3
"""Render the Instagram carousel: python3 render.py [lang ...] [--slides 1,2] [--guides]
Captures each slide at 2x in headless Chrome (shoot.mjs) and downsamples to 1080x1350."""
import json, os, subprocess, sys, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
args = [a for a in sys.argv[1:] if not a.startswith("--")]
langs = args or ["ko", "en", "ja", "zh", "es", "fr"]
slides = [1, 2, 3, 4]
for a in sys.argv[1:]:
    if a.startswith("--slides="):
        slides = [int(s) for s in a.split("=", 1)[1].split(",")]
guides = "&guides=1" if "--guides" in sys.argv else ""
tmp = tempfile.mkdtemp(dir=os.environ.get("SCRATCH"))
jobs = []
for lang in langs:
    for s in slides:
        jobs.append({
            "url": f"file://{HERE}/insta.html?lang={lang}&slide={s}{guides}",
            "width": 1080, "height": 1350, "scale": 2,
            "out": f"{tmp}/{lang}_{s}.png",
        })
jp = f"{tmp}/jobs.json"
json.dump(jobs, open(jp, "w"))
subprocess.run(["node", f"{HERE}/shoot.mjs", jp], check=True)
for j in jobs:
    lang, s = os.path.basename(j["out"])[:-4].split("_")
    os.makedirs(f"{OUT}/{lang}", exist_ok=True)
    im = Image.open(j["out"]).convert("RGB").resize((1080, 1350), Image.LANCZOS)
    dest = f"{OUT}/{lang}/{lang}_{s}.png" if not guides else f"{tmp}/guides_{lang}_{s}.png"
    im.save(dest, optimize=True)
    print(dest)
