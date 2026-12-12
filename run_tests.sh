#!/usr/bin/env sh
# Runs every Node engine test, then every browser test (needs: pip install playwright && playwright install chromium).
cd "$(dirname "$0")" || exit 1
fail=0
for f in test_*.js; do node "$f" >/dev/null 2>&1 && echo "PASS $f" || { echo "FAIL $f"; fail=1; }; done
if python3 -c "import playwright" 2>/dev/null; then
  for f in test_*ui*.py; do python3 "$f" >/dev/null 2>&1 && echo "PASS $f" || { echo "FAIL $f"; fail=1; }; done
else echo "SKIP browser tests (Playwright not installed)"; fi
exit $fail
