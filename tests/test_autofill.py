from planogram.autofill import Candidate, propose
from planogram.rules import Rule

LIMITS = dict(shelf_width_mm=1200, shelf_depth_mm=400, band_mm=350, load_headroom_g=19_000)


def cand(i, brand="Field Day", w=75, h=110, d=75, wt=430, vel=30.0):
    return Candidate(i, brand, w, h, d, wt, vel, 0.2)


def test_respects_max_facings():
    out = propose(existing=[], candidates=[cand(1)], rules=[Rule("max_facings", "hard", 2)], **LIMITS)
    assert out.items[0].facings == 2


def test_rejects_too_tall():
    out = propose(existing=[], candidates=[cand(1, h=400)], rules=[], **LIMITS)
    assert out.rejected[0].reason == "too tall"


def test_rejects_too_deep():
    out = propose(existing=[], candidates=[cand(1, d=500)], rules=[], **LIMITS)
    assert out.rejected[0].reason == "too deep"


def test_brand_block_orders_brands_together():
    out = propose(existing=[], candidates=[cand(1, "A", vel=5), cand(2, "B", vel=40), cand(3, "A", vel=4)],
                  rules=[], **LIMITS)
    assert [i.product_id for i in out.items] == [2, 1, 3]


def test_load_headroom_stops_placement():
    out = propose(existing=[], candidates=[cand(1, wt=5000)], rules=[], **{**LIMITS, "load_headroom_g": 1000})
    assert out.items == []
    assert "load" in out.rejected[0].reason


def test_share_cap_rejects_second_item_of_brand():
    out = propose(existing=[], candidates=[cand(1, w=600), cand(2, w=600)],
                  rules=[Rule("brand_share_cap", "soft", 60)], **LIMITS)
    assert len(out.items) == 1
    assert "cap" in out.rejected[0].reason
