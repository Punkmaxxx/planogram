"""Pull each product's og:image into a sprite, keyed by code."""

from __future__ import annotations

import argparse
import io
import json
import re
import sqlite3
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "planogram.db"
DIR = next((p for p in (ROOT / "web" / "sprites", ROOT / "data" / "sprites") if p.is_dir()),
           ROOT / "web" / "sprites")
MANIFEST, PROV = DIR / "_manifest.json", DIR / "_page.json"
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/124.0 Safari/537.36")
MAX_H = 480
OG = re.compile(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', re.I)
TW = re.compile(r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)', re.I)
IMG = re.compile(r'<img[^>]+src=["\']([^"\']+\.(?:jpe?g|png|webp))', re.I)


def get(url: str, referer: str = "", timeout: int = 30) -> bytes:
    headers = {"User-Agent": UA, "Accept": "*/*"}
    if referer:
        headers["Referer"] = referer
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def sync() -> int:
    files = {p.stem for p in DIR.glob("*.webp")}
    MANIFEST.write_text(json.dumps(sorted(files)))
    return len(files)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--brand", required=True)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--sleep", type=float, default=1.2)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    con = sqlite3.connect(DB)
    rows = con.execute(
        "select code, source_url from product where brand=? and source_url is not null "
        "order by code", (a.brand,)).fetchall()
    con.close()

    todo = [(c, u) for c, u in rows if not (DIR / f"{c}.webp").is_file()]
    if a.limit:
        todo = todo[:a.limit]
    print(f"{len(todo)} to fetch for {a.brand}")

    prov = json.loads(PROV.read_text()) if PROV.is_file() else {}
    n = 0
    for code, page in todo:
        print(f"  {code}  {page[:90]}")
        try:
            html = get(page).decode("utf-8", "replace")
        except Exception as e:
            print(f"    page: {e}")
            continue
        hits = OG.findall(html) or TW.findall(html) or IMG.findall(html)
        if not hits:
            print("    no image tag")
            continue
        src = urllib.parse.urljoin(page, hits[0].replace("&amp;", "&"))
        try:
            im = Image.open(io.BytesIO(get(src, referer=page))).convert("RGBA")
            im.load()
        except Exception as e:
            print(f"    image: {e}")
            continue
        if a.dry_run:
            print(f"    would use {src[:90]}")
            continue
        im.thumbnail((MAX_H * 2, MAX_H))
        im.save(DIR / f"{code}.webp", "WEBP", quality=88, method=6)
        prov[code] = src
        n += 1
        time.sleep(a.sleep)

    if not a.dry_run:
        PROV.write_text(json.dumps(prov, indent=1, sort_keys=True))
        print(f"\nwrote {n}; manifest now {sync()}")


main()