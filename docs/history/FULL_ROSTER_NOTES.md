# League Build Lab — Full Champion Roster Foundation

**Continuation from `League_Build_Lab_Champions_Continued_Website.zip`.** The original approved Experiment three-column home page was not redesigned. On the default Master Yi versus Veigar settings, the browser screenshot is pixel-identical to that ZIP.

## What changed

- 173 champions, including Locke, are selectable as **your champion** and as **the opponent** using the same two clickable portrait/name areas. Search within the existing modal; no added home-page panel.
- The original two audited player models (Master Yi, Garen) and three direct-hit enemy models (Veigar, Annie, Lux) still work offline. Existing Decision Evidence, Threat Window, Notebook, sharing, uncapped AP, and item picker remain.
- All 173 names are bundled offline in `roster.js`. Champion icons use Riot's patch-pinned Data Dragon URL and degrade to existing fallback monograms without connectivity.
- The app makes an optional request to Riot Data Dragon `16.21.1`'s `champion.json`. If successful, it imports and validates individual **base statistics** for other player champions. Incoming direct Q/W/R from modeled opponents then uses those stats; those player champions' own spells, passives, defensive mechanics, and attack timings remain excluded. Data Dragon is version-pinned, not an automatic patch updater.
- Selecting an **opponent without a supported spell-event model** or a **player with no verified stats yet** shows “NOT MODELED”, blank numerical outcomes, no event timeline and no ranked recommendation. This is deliberate; an unknown mechanic is never treated as 0 damage or a win.
- Selected champion IDs are saved in the existing notebook and share codes, including not-yet-modeled picks.
- Service worker cache version bumped and `roster.js` added, preserving the existing PWA / Windows launcher.

## Truthful scope

- **173 selectable** does **not** mean 173 simulated. Offline quantitative matchups still begin with the previous six combinations.
- This is an exploratory deterministic exercise, not a real-game win predictor, and uses focused item effects / assumptions from previous versions.
- Optional Data Dragon request requires browser connectivity and successful CORS; a standalone file stays usable without it, with only the previously tested offline numerical models.
- Patch data is fixed to **26.21 / Data Dragon 16.21.1** until a separate patch validation system is developed.
- Latest champion list / champion data schema references: https://www.leagueoflegends.com/en-us/champions/ and https://developer.riotgames.com/docs/lol

## New tests

```
node test_engine.js
node test_discovery.js
node test_decision.js
node test_encounters.js
node test_champions.js
node test_full_roster.js
python test_full_roster_ui.py
python test_champion_ui.py
python test_ui.py
```

`test_full_roster_ui.py` uses Chromium to compare the initial page to the prior ZIP pixel-by-pixel, tests search and selection of 173 entries, validates the pending-model state, saving and reloading an unsupported pick, and runs a synthetic Data Dragon test fixture. The synthetic fixture verifies parsing only; its numerical values are *not* evidence for live champion stats.

Two historical pixel-comparison scripts that rely on older ZIPs are in `historical-tests/` and are not part of this release's acceptance run.

## Next priority

Modularize validated offensive ability models, status effects and defensive champion passives, then expand combat coverage across opponents and player kits. Preserve the original page layout, and keep source patch verification explicit.
