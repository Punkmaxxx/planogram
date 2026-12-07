# Planogram

2D elevation planogram service. Depth is capacity, never a rendered axis: a
placement stores facings and stack, and total units derive as
`facings × floor(usable_depth / product_depth) × stack`.

Seed catalogue covers 46 brands drawn from UNFI-carried and direct-import sources;
dimensions are format estimates and every product row is `verified = 0` until measured.
## Run

    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    python -m planogram.seed            # loads data/catalogue.csv
    uvicorn planogram.main:app --reload

Editor at http://127.0.0.1:8000/ · OpenAPI at /docs

## Test

    pip install -r requirements-dev.txt
    pytest -q
    ruff check . && mypy src

## Rules

Rules are rows, not code: `max_facings`, `min_facings`, `stack_limit`,
`brand_share_cap`, `eye_level`, `brand_block`. Each is `hard` or `soft` and can
be disabled. Hard findings block `POST /fixtures/{id}/approve`.

Auto-fill never mutates. `POST /shelves/{id}/autofill` returns a proposal with
per-item reasons and rejections; `POST /proposals/{id}/apply` commits the
accepted subset.

## Data status

The catalogue is a scaffold, not a measurement.

- Dimensions come from `data/formats.csv` presets, never from the product. Every
  row is `verified = 0` until someone measures it, so plausible-looking numbers
  are still estimates.
- 49 products have no barcode. `upc` is optional and stores an empty string.
- 13 products carry a fabricated placeholder: 12 in `042599xxxxx` and one
  (`W46`) in `0425632xxxxx`. Replace a placeholder in place when a real GTIN
  turns up; never add a second row for the same item.
- 1116 products store an 8-digit EAN-8 rather than a 12-digit UPC-A. That is the
  real symbology, not zero padding, so do not re-pad them.
- 216 products have no sprite. `data/sprites/missing.txt` lists most of them and
  a missing sprite falls back to a labelled rectangle by design. Woodstock,
  Annie's, Field Day, Back to Nature and Kettle & Fire art came from the brand
  storefronts through `tools/fetch_*_sprites.py`; several brands publish no
  usable art at all.
- `W14` holds a unit code derived from a case-level GTIN, with the case listing
  recorded in `source_url`.
- `velocity` and `margin` are seeded deterministically from category and brand
  shape by `tools/seed_velocity.py`, not from sales.

`tools/check_upcs.py` reports barcode problems and `tools/export_catalogue.py`
refuses to export a catalogue that would not reseed. `data/sprites/` holds
provenance only; the served art is `web/sprites/`.

## Errors

RFC 9457 problem+json with a stable `code`. Register a code in `errors.py` and
add a test before raising it.

## Clean room

Derived from public marketing, help-centre pages and file-format documentation.
No SPINS binary, schema or asset was inspected.

## Data notes

- Every product row is `verified = 0` until its dimensions are measured.
- UPCs: blank cells are documented in `data/lookup_queue.csv`; all
  placeholder-synthetic and case-vs-unit errors found in the original
  catalogue have been removed or corrected with sourced values.
- 1,090 rows carry 8-digit EAN-8 barcodes: kept as-is, never zero-padded.
- Formats map to presets in `data/formats.csv`; the sync tool
  (`tools/sync_catalogue.py`) never overwrites measured dimensions.
