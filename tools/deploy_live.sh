#!/usr/bin/env sh
# Deploys the live game lookup server (live/worker.js) to Cloudflare, copies today's Riot key into it,
# and writes the server's address into data/live_config.js for the site.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (repository secrets); without them it does nothing.
set -eu
cd "$(dirname "$0")/.."
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] || [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then echo "Live server: Cloudflare secrets not set; skipped."; exit 0; fi
LOG="$(mktemp)"
(cd live && npx --yes wrangler@4 deploy) >"$LOG" 2>&1 || { echo "Live server: deploy failed"; grep -v -i "token" "$LOG" | tail -20; rm -f "$LOG"; exit 1; }
URL="$(grep -Eo 'https://[a-z0-9.-]+\.workers\.dev' "$LOG" | head -1 || true)"
rm -f "$LOG"
if [ -n "${RIOT_API_KEY:-}" ]; then
  printf '%s' "$RIOT_API_KEY" | (cd live && npx --yes wrangler@4 secret put RIOT_API_KEY) >/dev/null 2>&1 && echo "Live server: Riot key updated." || echo "Live server: could not update the Riot key."
fi
# A real lookup of a well-known public player: the server must answer with a game or "not in a game",
# not an error. Only then does the site get the address (so "Find my game" never shows while broken).
if [ -n "$URL" ]; then
  echo "Live server: address $URL"
  ANSWER=""
  for wait in 10 20 40 60; do
    sleep "$wait"
    ANSWER="$(curl -sS -m 20 -w ' HTTP %{http_code}' -H 'Origin: https://fluffynote.github.io' "$URL/game?id=Hide%20on%20bush%23KR1&region=kr" 2>&1 | head -c 300 || true)"
    echo "Live server check: $(printf '%s' "$ANSWER" | head -c 80)"
    case "$ANSWER" in *'"inGame":'*) break;; esac
  done
  case "$ANSWER" in *'"inGame":'*) ;; *) echo "Live server: the check lookup failed; the site keeps Find my game hidden."; URL="";; esac
  if [ -n "$URL" ]; then
    # The server must refuse other websites and bad input, and answer the site's browser pre-check.
    A="$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://example.com' "$URL/game?id=Hide%20on%20bush%23KR1&region=kr")"
    B="$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://fluffynote.github.io' "$URL/game?id=bad&region=kr")"
    C="$(curl -s -o /dev/null -w '%{http_code}' -X OPTIONS -H 'Origin: https://fluffynote.github.io' "$URL/game")"
    echo "Live server checks: other website $A (want 403), bad Riot ID $B (want 400), browser pre-check $C (want 204)"
    # A real game in progress, looked up end to end (prints counts only).
    node tools/live_e2e.js "$URL" || true
  fi
fi
if [ -n "$URL" ]; then
  printf '%s\n%s\n' "/* Live game lookup server address. Written by the \"Publish site\" workflow after it deploys the server; empty until then. */" \
    "(function(root){const CONFIG={url:\"$URL\"};root.LabLiveConfig=CONFIG;if(typeof module!=='undefined')module.exports=CONFIG;})(typeof window!=='undefined'?window:globalThis);" > data/live_config.js
  echo "Live server: deployed at $URL"
else echo "Live server: deployed, but no workers.dev address was printed (is a workers.dev subdomain set up in Cloudflare?)"; fi
