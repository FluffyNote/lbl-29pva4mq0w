# Counterattack Inspector — November 4, 2026

## Purpose

Continue the existing **League Build Lab — The Experiment** without replacing the approved homepage. All incoming survival simulation, MR breakpoint, Threat Window, champion selection, uncapped AP, and notebook systems are preserved. This milestone adds a deliberately limited **outgoing single-hit inspector** accessed from the already-existing gold **Why this item?** popup.

## How to open it

1. Open `Standalone_Demo.html` or serve `index.html` locally.
2. Stay on a supported Master Yi or Garen matchup against Veigar, Annie, Lux or Ahri.
3. Click the gold insight banner below the two survival results.
4. Click **Inspect my counterattack**.
5. Review the item-by-item hit breakdown. For Garen, click a target health preset (100%, 50%, or 25%) to see his R's missing-health scaling.
6. Return via **Back to why this item**.

There is no extra permanent homepage panel. Existing visual arrangement remains unchanged.

## Engine architecture

- `offense_models.js`: independently testable outgoing attack registry; requires `LabEngine` and never changes its survival equations.
- For **Master Yi**, a single basic attack and one *primary* Alpha Strike Q mark are modeled. Q base physical damage is `20/40/60/80/100 + 70% total AD`. Its first mark may apply Wit's End magic on-hit and Yi Wuju Style E true on-hit at the item's/ability's documented 75% on-hit effectiveness. No repeat marks/bounces, critical strikes, attack pattern, Double Strike, healing or animation time.
- For **Garen**, single basic attack, empowered Q and isolated R are modeled. Q is one basic attack plus `30/60/90/120/150 + 50% total AD` bonus physical damage, plus on-hit once. R is `125/200/275 + 25/30/35% target missing HP` **true** damage when R is available (levels 6/11/16). Q silence, attack resets and E spins are excluded.
- **Q rank** uses an *illustrative Q-priority plan*: the highest legal rank for champion level. **Enemy level** remains the existing model's opponent level (`veigarLevel`, currently 11 in the default demo).
- **Enemy HP** uses unmodified base HP at that level; choose 100%, 50%, or 25% before the isolated Garen R. Enemy items, shields, passives, rune damage/reduction and additional health are not included. These are **not chained events**: the inspector never adds Q damage to a subsequent R health calculation.
- Four modeled enemies have published base HP/HP-growth: Veigar 580+108, Annie 560+96, Lux 580+99, Ahri 590+104. Armor/MR use existing simplified enemy-stat assumptions from the original four-second attack sample (no enemy items).
- Magic damage uses MR; physical damage uses armor; true damage bypasses both. It is possible for two items to have equal R damage even if one dramatically changes the survival outcome.
- **Enemy HP preset is saved/shared** in the existing scenario schema as `enemyHpPct`. The default remains 100%. No change to the main survival timeline or its 4-second auto estimates.
- Other selected player champions remain **not modeled** for outgoing champion abilities. The inspector never fabricates ability formulas from base stats alone.

## Sources and patch status

Patch-labeled 26.21 snapshot (not a live patch service):
- Master Yi Alpha Strike, including reduced first-hit on-hit strength: https://wiki.leagueoflegends.com/en-us/Master_Yi
- Garen Q / R details: https://wiki.leagueoflegends.com/en-us/Garen
- Official Garen R change from 26.14: https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-14-notes/
- Champion baseline stats: https://wiki.leagueoflegends.com/en-us/List_of_champions/Base_statistics

Note: The older engine's item numbers, and its simplified target armor/MR, have been **preserved**, not independently recertified for patch 26.21. This is a sandbox estimator, not a verified complete duel simulator.

## Verification

Run `node test_offense_models.js` and all original Node test scripts. `test_offense_ui.py` compares the original and new homepages pixel-for-pixel, exercises both champions, Garen R health presets, notebook persistence, share code, and a mobile screen. Other shipped browser regression tests were updated for the new module load order.

## Next milestone

Add independent mechanics fixtures per champion, then work toward item-effect plugins for all 6 inventory slots, all while exposing coverage status rather than hiding unknown interactions behind plausible numbers. The UI should only evolve when an improvement genuinely reduces steps or confusion.
