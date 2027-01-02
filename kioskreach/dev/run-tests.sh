#!/bin/sh
# Prints FAIL lines or tracebacks when something is broken.
cd "$(dirname "$0")" && node test/hours.js | grep -v "^bad 0"; for t in test/*.py; do case "$t" in */plain.py|*/kioskmode.py) continue;; esac; echo "== $t"; timeout 150 python3 "$t" 2>&1 | grep -v '^OK\|agent-proxy'; done
