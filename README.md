# Planogram

2D elevation planogram service. Depth is capacity, never a rendered axis: a
placement stores facings and stack, and total units derive as
`facings × floor(usable_depth / product_depth) × stack`.

Seed catalogue covers nine UNFI-carried brands. Dimensions are format
estimates and every product row is `verified = 0` until measured.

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

## Errors

RFC 9457 problem+json with a stable `code`. Register a code in `errors.py` and
add a test before raising it.

## Clean room

Derived from public marketing, help-centre pages and file-format documentation.
No SPINS binary, schema or asset was inspected.
