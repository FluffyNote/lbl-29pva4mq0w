#!/usr/bin/env sh
# Downloads the wiki's champion list and flags champions whose ability numbers changed since they were verified.
set -eu
cd "$(dirname "$0")/.."
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
curl -fsS "https://wiki.leagueoflegends.com/en-us/Module:ChampionData/data?action=raw" -o "$WORK/ChampionData.lua"
python3 -I tools/check_ability_drift.py "$WORK/ChampionData.lua" "$@"
