#!/usr/bin/env bash
source "$(dirname "$0")/lib.sh"
$PYTHON ops/59_fd_fix.py 2>&1 | tee "$AUDIT_DIR/fd_fix.txt"
echo ">> paste the output — especially the proposed-UPC-corrections table"
