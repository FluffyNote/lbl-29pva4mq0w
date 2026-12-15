#!/usr/bin/env sh
# One-command patch refresh: data, images, version labels, tests, builds.
#   tools/update_patch.sh            -> uses the newest Data Dragon version
#   tools/update_patch.sh 16.25.1    -> uses that version
# Exits 0 with "UP TO DATE" when the bundle already matches. Needs curl, python3 + Pillow, node,
# and (for browser tests) Playwright. Ability formulas and hand-modeled items are NOT changed here:
# read the patch notes for those (docs/UPDATING_A_PATCH.md, step 3-4).
set -eu
cd "$(dirname "$0")/.."
DD="${1:-}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
if [ -z "$DD" ]; then
  curl -fsS https://ddragon.leagueoflegends.com/api/versions.json -o "$WORK/versions.json"
  DD="$(python3 -I -c 'import json,sys;print(json.load(open(sys.argv[1]))[0])' "$WORK/versions.json")"
fi
echo "$DD" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "Bad version: $DD"; exit 2; }
MAJOR="${DD%%.*}"; REST="${DD#*.}"; MINOR="${REST%%.*}"
PATCH="$((MAJOR + 10)).$MINOR"          # Data Dragon 16.24.1 = game patch 26.24
OLD_DD="$(sed -n "s/.*DD_VERSION='\([0-9.]*\)'.*/\1/p" data/champion_stats.js)"
OLD_PATCH="$(sed -n "s/.*const PATCH='\([0-9.]*\)',DD_VERSION.*/\1/p" data/champion_stats.js)"
if [ "$DD" = "$OLD_DD" ] && [ "${FORCE:-0}" != 1 ]; then echo "UP TO DATE ($DD = patch $PATCH)"; exit 0; fi
echo "Updating $OLD_DD (patch $OLD_PATCH) -> $DD (patch $PATCH)"

curl -fsS "https://ddragon.leagueoflegends.com/cdn/$DD/data/en_US/champion.json" -o "$WORK/champion.json"
curl -fsS "https://ddragon.leagueoflegends.com/cdn/$DD/data/en_US/item.json" -o "$WORK/item.json"
curl -fsS "https://wiki.leagueoflegends.com/en-us/Module:ChampionData/data?action=raw" -o "$WORK/ChampionData.lua"

python3 -I tools/update_champions.py "$WORK/champion.json" "$WORK/ChampionData.lua" "$DD" "$PATCH" --write
python3 -I tools/update_items.py "$WORK/item.json" "$DD"
python3 -I tools/update_keys.py "$WORK/champion.json" "$DD"
python3 -I tools/update_profiles.py "$WORK/champion.json" "$DD"
python3 -I tools/update_draft.py "$WORK/ChampionData.lua" data/champion_draft.js || echo "Draft data not refreshed; keeping the previous file."
mkdir -p "$WORK/champs"
python3 -I -c 'import json,sys;print("\n".join(sorted(json.load(open(sys.argv[1]))["data"])))' "$WORK/champion.json" | while read -r C; do
  case "$C" in *[!A-Za-z0-9]*) continue;; esac
  curl -fsS "https://ddragon.leagueoflegends.com/cdn/$DD/data/en_US/champion/$C.json" -o "$WORK/champs/$C.json" || true
done
python3 -I tools/update_cooldowns.py "$WORK/champs" "$DD"
python3 -I tools/update_cc.py "$WORK/champion.json" "$WORK" "$DD" || echo "Crowd-control data not refreshed; keeping the previous file."
python3 -I tools/update_assets.py "$DD"

# Version labels (only when the patch actually changed).
if [ "$OLD_DD" != "$DD" ]; then
  OP="$(echo "$OLD_PATCH" | sed 's/\./\\./')"; OD="$(echo "$OLD_DD" | sed 's/\./\\./g')"
  sed -i "s/PATCH $OP/PATCH $PATCH/; s/rail-version\">$OP</rail-version\">$PATCH</" index.html
  sed -i "s/const PATCH='$OP';/const PATCH='$PATCH';/" data/items.js
  sed -i "s|cdn/$OD/|cdn/$DD/|g; s/Data Dragon $OD/Data Dragon $DD/g" engine.js
  sed -i "s/const CACHE='lbl-experiment-v\([0-9]*\)-[^']*'/const CACHE='lbl-experiment-v\1-patch-$(echo "$PATCH" | tr . -)'/" sw.js
  echo "NOTE: engine.js SOURCES still links the $OLD_PATCH patch notes and ability_models.js VERIFIED is $OLD_PATCH."
  echo "      Review the $PATCH patch notes for modeled champions/items before changing those."
fi

./run_tests.sh || { echo "TESTS FAILED: review before publishing"; exit 1; }
mkdir -p site
python3 build_standalone.py --site site/index.html   # also rebuilds Standalone_Demo.html
rm -rf site/assets && cp -r assets site/assets
echo "DONE: patch $PATCH ready. Publish site/ (index.html + assets/)."
