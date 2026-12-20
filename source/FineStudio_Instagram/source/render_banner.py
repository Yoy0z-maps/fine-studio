#!/usr/bin/env python3
"""Render the 3-post profile banner: python3 render_banner.py [--guides]
Captures banner.html (3240x1440) at 2x, then cuts it into three 1080x1440 posts in ../banner/:
tile_1_left.png, tile_2_center.png, tile_3_right.png, plus banner_full.png (the whole row, for review).
Post them right to left (tile 3 first), since the newest post lands top-left of the grid."""
import json, os, subprocess, sys, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "banner")
W, H, T, SCALE = 3240, 1440, 1080, 2
guides = "?guides=1" if "--guides" in sys.argv else ""
tmp = tempfile.mkdtemp(dir=os.environ.get("SCRATCH"))
raw = os.path.join(tmp, "banner.png")
jp = os.path.join(tmp, "jobs.json")
json.dump([{"url": f"file://{HERE}/banner.html{guides}", "width": W, "height": H, "scale": SCALE, "out": raw}], open(jp, "w"))
subprocess.run(["node", os.path.join(HERE, "shoot.mjs"), jp], check=True)
os.makedirs(OUT, exist_ok=True)
big = Image.open(raw).convert("RGB")
dest = OUT if not guides else tmp
big.resize((W, H), Image.LANCZOS).save(os.path.join(dest, "banner_full.png"), optimize=True)
for i, name in enumerate(["tile_1_left", "tile_2_center", "tile_3_right"]):
    # Cut from the 2x capture, then downsample each tile, so edges stay exact.
    tile = big.crop((i * T * SCALE, 0, (i + 1) * T * SCALE, H * SCALE)).resize((T, H), Image.LANCZOS)
    tile.save(os.path.join(dest, f"{name}.png"), optimize=True)
print(dest)
