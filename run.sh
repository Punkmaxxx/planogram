#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -e .
fi

source .venv/bin/activate

python -m compileall -q src/planogram
if [ ! -f planogram.db ]; then
  python -m planogram.seed
fi

exec uvicorn planogram.main:app --reload --port 8000
