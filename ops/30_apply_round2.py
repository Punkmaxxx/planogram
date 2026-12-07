#!/usr/bin/env python3
"""Extend data/disposition.csv with verified round-2 evidence: 3 rebrands,
7 UPC fills, blank every fabricated placeholder (queued for lookup).
Also teaches ops/28 the blank_upc action. Idempotent."""
from __future__ import annotations

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from planogram.upc import parse  # noqa: E402

NEW = [
    {"code": "PCF056", "action": "rebrand+upc", "new_brand": "Talenti",
     "new_category": "Frozen Desserts", "new_upc": "00186852000372",
     "reason": "Talenti Pacific Coast Pistachio pint; UPC embedded in Talenti's own URL",
     "source": "https://www.talentigelato.com/us/en/p/pacific-coast-pistachio-gelato.html"},
    {"code": "PCF019", "action": "rebrand", "new_brand": "Ocean's Halo",
     "new_category": "Grocery", "new_upc": "",
     "reason": "Ocean's Halo Organic Pacific Wakame is its own brand",
     "source": "https://shop.oceanshalo.com/products/organic-pacific-wakame-2-pack"},
    {"code": "PCF022", "action": "rebrand", "new_brand": "Ocean's Halo",
     "new_category": "Grocery", "new_upc": "",
     "reason": "Ocean's Halo Organic Pacific Kombu is its own brand",
     "source": "https://shop.oceanshalo.com/products/organic-pacific-kombu-2-pack"},
    {"code": "TGC006", "action": "rebrand", "new_brand": "MadeGood",
     "new_category": "Snacks", "new_upc": "",
     "reason": "MadeGood Vanilla Crispy Squares is MadeGood's product",
     "source": "https://www.madegoodfoods.com/products/vanilla-crispy-squares"},
    {"code": "NFR002", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "043182008549", "reason": "OFF exact match", "source": "OFF 043182008549"},
    {"code": "NFR005", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "713556000232", "reason": "OFF exact match (reject creamer decoy)",
     "source": "OFF 713556000232"},
    {"code": "NFR009", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "043182008525", "reason": "OFF strong match", "source": "OFF 043182008525"},
    {"code": "NFR016", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "043182008365", "reason": "OFF name-explicit match",
     "source": "OFF 043182008365"},
    {"code": "FD243", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "042563604844", "reason": "OFF score 1.0, Field Day prefix",
     "source": "OFF 042563604844"},
    {"code": "FD194", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "042563604936", "reason": "OFF strong, Field Day prefix",
     "source": "OFF 042563604936"},
    {"code": "FD190", "action": "upc", "new_brand": "", "new_category": "",
     "new_upc": "042563604837",
     "reason": "OFF moderate: name-explicit, brand field empty — review",
     "source": "OFF 042563604837"},
]

# teach ops/28 the blank_upc action
t = (ROOT / "ops/28_disposition.py").read_text()
if 'if d["action"] == "blank_upc":' not in t:
    t = t.replace(
        '    if d["new_upc"]:\n        new["upc"] = d["new_upc"]\n',
        '    if d["new_upc"]:\n        new["upc"] = d["new_upc"]\n'
        '    if d["action"] == "blank_upc":\n        new["upc"] = ""\n', 1)
    (ROOT / "ops/28_disposition.py").write_text(t)
    print("  applied: ops/28 blank_upc action")

# canonicalize UPC fills through upc.parse before writing dispositions
for e in NEW:
    raw = e["new_upc"]
    if raw:
        p = parse(raw)
        e["new_upc"] = p.value if p else ""

dispo = ROOT / "data/disposition.csv"
with dispo.open(newline="") as fh:
    existing = list(csv.DictReader(fh))
have = {(r["code"], r["action"]) for r in existing}
added = [e for e in NEW if (e["code"], e["action"]) not in have]
added += [{"code": r["code"], "action": "blank_upc", "new_brand": "",
           "new_category": "", "new_upc": "",
           "reason": "fabricated placeholder barcode - unit UPC unknown",
           "source": "placeholder range 4259xxxxxxxx"}
          for r in csv.DictReader((ROOT / "data/catalogue.csv").open(newline=""))
          if (v := (r["upc"] or "").strip()).isdigit()
          and (4259000000 <= (n := int(v)) <= 4259999999
               or 4259900000 <= n <= 4259999999)
          and (r["code"], "blank_upc") not in have]
if not added:
    print("  skip: no new dispositions")
    sys.exit(0)
fields = ["code", "action", "new_brand", "new_category", "new_upc",
          "reason", "source"]
with dispo.open("a", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
    w.writerows(added)
print(f"  appended {len(added)} dispositions "
      f"({sum(1 for a in added if a['action'] == 'blank_upc')} placeholder blanks)")
