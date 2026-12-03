"""Validate the seed catalogue without touching the database."""

from __future__ import annotations

import csv
import sys
from pathlib import Path

from planogram.seed import gtin_check, load_formats

problems: list[str] = []


def main() -> int:
    formats = load_formats()
    seen: set[str] = set()
    with Path("data/catalogue.csv").open(newline="") as fh:
        for n, row in enumerate(csv.DictReader(fh), start=2):
            if row["code"] in seen:
                problems.append(f"line {n}: duplicate code {row['code']}")
            seen.add(row["code"])
            if row["format"] not in formats:
                problems.append(f"line {n}: unknown format {row['format']}")
            try:
                gtin_check(row["upc"])
            except Exception as exc:  # noqa: BLE001
                problems.append(f"line {n}: {exc}")
            w, h, d, wt = formats.get(row["format"], (0, 0, 0, 0))
            if not all((w, h, d, wt)):
                problems.append(f"line {n}: non-positive dimension")
    for p in problems:
        print(p)
    print(f"{len(seen)} rows, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
