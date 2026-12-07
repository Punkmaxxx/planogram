# ruff: noqa: ANN001, ANN201
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src" / "planogram"


def test_no_bak_or_pre_copies_under_src():
    junk = [p.name for p in SRC.rglob("*")
            if p.is_file() and (".bak" in p.name or p.name.endswith(".pre"))]
    assert junk == [], f"stale copies under src/: {junk}"
