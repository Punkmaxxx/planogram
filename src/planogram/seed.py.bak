"""Idempotent catalogue loader with a per-row validation report.

UPC is optional: an empty cell stores an empty string; a present value is
validated (an 11-digit body gets a check digit appended, 12 digits must
already carry the correct one). Unknown formats, duplicate codes and bad
UPCs are reported per row instead of aborting the whole load.
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

from sqlmodel import Session, SQLModel, create_engine, select

from .config import settings
from .errors import CatalogueError
from .models import Product, RuleRow
from .rules import DEFAULTS, DEFAULT_SEVERITY, RULE_TYPES

Dims = tuple[int, int, int, int]


def gtin_check(body11: str) -> str:
    """UPC-A check digit: weight 3 on odd positions (1-indexed), 1 otherwise."""
    if len(body11) != 11 or not body11.isdigit():
        raise CatalogueError(f"bad GTIN body {body11!r}")
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(body11))
    return body11 + str((10 - total % 10) % 10)


def load_formats() -> dict[str, Dims]:
    out: dict[str, Dims] = {}
    with Path(settings().formats).open(newline="") as fh:
        for row in csv.DictReader(fh):
            dims: Dims = (
                int(row["width_mm"]), int(row["height_mm"]),
                int(row["depth_mm"]), int(row["weight_g"]),
            )
            if any(d <= 0 for d in dims):
                raise CatalogueError(f"format {row['code']!r} has non-positive dimensions {dims}")
            out[row["code"]] = dims
    return out


def _clean_upc(raw: str) -> str:
    value = raw.strip()
    if not value:
        return ""
    if len(value) == 11 and value.isdigit():
        return gtin_check(value)
    if len(value) == 12 and value.isdigit() and value[-1] == gtin_check(value[:11])[-1]:
        return value
    raise CatalogueError(f"bad UPC {value!r}")


def _read_rows(path: Path, formats: dict[str, Dims]) -> tuple[list[dict], list[str]]:
    valid: list[dict] = []
    problems: list[str] = []
    seen: set[str] = set()
    with path.open(newline="") as fh:
        for n, row in enumerate(csv.DictReader(fh), start=2):
            code = (row.get("code") or "").strip()
            if not code:
                problems.append(f"line {n}: empty code")
                continue
            if code in seen:
                problems.append(f"line {n}: duplicate code {code}")
                continue
            seen.add(code)
            fmt_code = (row.get("format") or "").strip()
            dims = formats.get(fmt_code)
            if dims is None:
                problems.append(f"line {n}: {code} unknown format {fmt_code!r}")
                continue
            try:
                upc = _clean_upc(row.get("upc") or "")
            except CatalogueError as exc:
                problems.append(f"line {n}: {code} {exc}")
                continue
            valid.append({
                "code": code, "upc": upc, "brand": row["brand"],
                "description": row["description"], "category": row["category"],
                "velocity": float(row["velocity"] or 0), "margin": float(row["margin"] or 0),
                "dims": dims,
            })
    return valid, problems


def run() -> tuple[int, int, list[str]]:
    engine = create_engine(
        settings().db,
        connect_args={"check_same_thread": False} if settings().db.startswith("sqlite") else {},
    )
    SQLModel.metadata.create_all(engine)

    formats = load_formats()
    valid, problems = _read_rows(Path(settings().seed), formats)

    added, skipped = 0, 0
    with Session(engine) as db:
        existing = {p.code for p in db.exec(select(Product)).all()}
        for row in valid:
            if row["code"] in existing:
                skipped += 1
                continue
            w, h, d, wt = row["dims"]
            db.add(Product(
                code=row["code"], upc=row["upc"], brand=row["brand"],
                description=row["description"], category=row["category"],
                width_mm=w, height_mm=h, depth_mm=d, weight_g=wt,
                velocity=row["velocity"], margin=row["margin"],
            ))
            added += 1
        if not db.exec(select(RuleRow)).first():
            for kind in RULE_TYPES:
                db.add(RuleRow(kind=kind, severity=DEFAULT_SEVERITY[kind], param=DEFAULTS[kind]))
        db.commit()
    return added, skipped, problems


if __name__ == "__main__":
    added, skipped, problems = run()
    print(f"seeded {added} products, {skipped} already present")
    for problem in problems:
        print(f"PROBLEM: {problem}")
    if problems:
        sys.exit(1)
