"""Drag semantics: swap, gap-preserving move, auto-space with locked obstacles."""


def _place(client, sh, pid, x):
    r = client.post(f"/api/v1/shelves/{sh['id']}/placements",
                    json={"product_id": pid, "x_mm": x})
    assert r.status_code == 201, r.text
    return r.json()


def _xs(client, fid):
    layout = client.get(f"/api/v1/fixtures/{fid}/layout").json()
    return {p["id"]: p["x_mm"] for p in layout["shelves"][0]["placements"]}


def test_swap_exchanges_positions(client, product, shelf, db):
    from planogram.models import Product
    b = Product(code="T002", upc="0", brand="B2", description="d2",
                category="c", width_mm=100, height_mm=100, depth_mm=50,
                weight_g=100)
    db.add(b)
    db.commit()
    db.refresh(b)
    _, sh = shelf
    a = _place(client, sh, product.id, 0)
    c = _place(client, sh, b.id, 300)
    r = client.post(f"/api/v1/placements/{a['id']}/swap",
                    json={"other_id": c["id"]})
    assert r.status_code == 200, r.text
    xs = _xs(client, shelf[0]["id"])
    assert xs[a["id"]] == 300 and xs[c["id"]] == 0


def test_swap_locked_is_409(client, product, shelf, db):
    from planogram.models import Product
    b = Product(code="T003", upc="0", brand="B2", description="d3",
                category="c", width_mm=100, height_mm=100, depth_mm=50,
                weight_g=100)
    db.add(b)
    db.commit()
    db.refresh(b)
    _, sh = shelf
    a = _place(client, sh, product.id, 0)
    c = _place(client, sh, b.id, 300)
    client.patch(f"/api/v1/placements/{c['id']}", json={"locked": True})
    r = client.post(f"/api/v1/placements/{a['id']}/swap",
                    json={"other_id": c["id"]})
    assert r.status_code == 409, r.text
    assert r.json()["code"] == "PLACEMENT_LOCKED"


def test_move_preserves_gaps(client, product, shelf, db):
    from planogram.models import Product
    b = Product(code="T004", upc="0", brand="B2", description="d4",
                category="c", width_mm=100, height_mm=100, depth_mm=50,
                weight_g=100)
    db.add(b)
    db.commit()
    db.refresh(b)
    _, sh = shelf
    a = _place(client, sh, product.id, 0)
    c = _place(client, sh, b.id, 400)
    r = client.post(f"/api/v1/placements/{a['id']}/move",
                    json={"delta": 999})
    assert r.status_code == 200, r.text
    xs = _xs(client, shelf[0]["id"])
    assert xs[c["id"]] == 400          # neighbours never move
    assert xs[a["id"]] >= 400 + 100    # landed after c, gap preserved


def test_auto_space_justifies(client, product, shelf):
    _, sh = shelf
    _place(client, sh, product.id, 0)
    _place(client, sh, product.id, 30)
    r = client.post(f"/api/v1/shelves/{sh['id']}/auto-space")
    assert r.status_code == 200, r.text
    xs = sorted(_xs(client, shelf[0]["id"]).values())
    gap1 = xs[0]
    gap2 = xs[1] - (xs[0] + 155)
    gap3 = 1200 - (xs[1] + 155)
    assert abs(gap1 - gap2) <= 2 and abs(gap2 - gap3) <= 2


def test_auto_space_respects_locked(client, product, shelf):
    _, sh = shelf
    a = _place(client, sh, product.id, 0)
    client.patch(f"/api/v1/placements/{a['id']}", json={"locked": True})
    _place(client, sh, product.id, 900)
    r = client.post(f"/api/v1/shelves/{sh['id']}/auto-space")
    assert r.status_code == 200, r.text
    xs = _xs(client, shelf[0]["id"])
    assert xs[a["id"]] == 0            # locked row never moves
