# League Build Lab — The Experiment (v2, patch 26.24)

Change one item and see whether you survive a specific enemy burst, by how much, and why. Every number comes from a formula you can inspect. When the app cannot model something honestly, it says so instead of guessing.

**Model version:** patch **26.24** (released Dec 8, 2026), Riot Data Dragon **16.24.1**. If Riot ships a newer patch, the top bar says "LIVE 26.xx NOT YET VERIFIED" when you're online, so the data is never relabelled behind your back.

## Run it

| You want to… | Do this |
|---|---|
| Use it on the web with friends | Put it on your own address: follow **`HOSTING.md`** (GitHub Pages updates itself every patch; Netlify Drop takes 2 minutes). Works on desktop and phones. |
| Try it right now, no install | Double-click **`Standalone_Demo.html`**. Works offline in Chrome, Edge, Firefox or Safari. |
| Use it as an app on Windows | Double-click **`START_ON_WINDOWS.bat`**. It starts a local server and opens `http://localhost:8000`. In Chrome or Edge, click the install icon in the address bar to add it as an app (it works offline after the first visit). If Python isn't installed, the launcher opens the standalone demo instead. |
| macOS / Linux | `python3 -m http.server 8000` in this folder, then open `http://localhost:8000`. |
| Phone | Open your hosted address (see `HOSTING.md`), then use "Add to Home Screen". |

Python is only needed for the local server. There's no build step and no dependencies.

## Using it

1. **Pick the fight.** Click either portrait to choose your champion (all 173) and the enemy (all 173). Every enemy has its abilities modeled; each one lists on screen what is included and what is left out.
2. **Set the moment.** Your level, the enemy's AP or bonus AD (no cap, so Veigar can stack forever), your starting HP, and which spells land.
3. **Compare.** Your current item on the left, the experiment on the right. The timeline shows each hit, and you can click any hit to see the maths.
4. **Explore.** The right panel ranks legal alternatives with a one-line reason, lists discoveries, shows your breakpoint (MR, armor or HP, depending on the damage type), and the lowest starting HP that survives.
5. **Go deeper (optional).** *Advanced assumptions* holds enemy level and ranks, enemy items (penetration and Abyssal Mask), threat options, and Zhonya's, Garen W, Force of Nature and Jak'Sho timing. *Build inventory* fills your other five slots. *Role quests* sets quest rewards. Click the gold insight banner for the deeper popups: what changed, trade-offs, shield reliability, counterattack, and survive-then-respond.
6. **Keep it.** *Save to notebook* (stays in this browser) or *Share experiment*, which copies a link that opens the site with your exact setup. Older links still load.

## Patch updates

On GitHub Pages, `.github/workflows/pages.yml` runs every day at 09:33 Istanbul time (06:33 UTC). It runs `tools/update_patch.sh` and `tools/check_drift.sh` (which flags champions whose ability numbers changed on the League Wiki with an on-screen warning), which refreshes champion stats, the roster (new champions appear automatically), the item catalog and the images when Riot has a new patch, then runs every test and republishes only if they pass. Ability formulas and hand-modeled items still need a person to read the patch notes. To build a hostable folder by hand: `tools/build_public.sh` makes `public/`. See `HOSTING.md` and `docs/UPDATING_A_PATCH.md`.

## Run the tests

```
./run_tests.sh            # macOS/Linux
RUN_TESTS_WINDOWS.bat     # Windows
```

- **Engine tests:** 27 Node suites, no dependencies (all 173 enemy models covered).
- **Browser tests:** 12 Playwright suites. Set up with `pip install playwright && playwright install chromium`. If Chromium lives somewhere unusual, set `CHROMIUM_PATH`.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | UI. Static, with no framework or build step. |
| `data/champion_stats.js` | Patch 26.24 stats for all 173 champions (generated). Data Dragon, with AD growth from the League Wiki because Data Dragon reports 0. |
| `data/items.js`, `data/items_catalog.js` | 128 items plus "No item": 54 hand-modeled, plus every other Summoner's Rift legendary from Data Dragon (stats only, generated). Each says whether it is fully modeled, partly modeled, or stats only. |
| `assets/` | 80×80 WebP portraits (173 champions) and item icons (128) from Data Dragon. |
| `tools/` | `update_patch.sh` (one-command patch refresh), `update_champions.py`, `update_items.py`, `update_assets.py`. |
| `ability_models.js` | Ability models for all 173 enemies: formulas, skill orders, options, notes. |
| `engine.js` | Combat simulation, penetration, shields, lifelines, analysis helpers. |
| `inventory.js`, `role_quests.js` | Build legality and role-quest rules. |
| `item_passives.js` | Item damage passives and actives (Spellblade, on-hit, Energized, burns, Luden's, damage amps, armor/MR shred, The Collector execute and more), used for your items and the enemy's items. |
| `offense_models.js` | Your damage (counts your items, quest, and the enemy items you set): full ability combo for every champion against the chosen opponent, plus single hits. |
| `tradeoff_models.js`, `reliability_models.js`, `response_models.js`, `sequence_conditions.js` | Deeper popups. |
| `sw.js`, `manifest.webmanifest`, `icon*` | Installable offline PWA. |
| `build_standalone.py` | Regenerates `Standalone_Demo.html` (images inlined). `--site site/index.html` builds the hosted page. |
| `docs/IMPROVEMENTS.md` | What changed in v2. |
| `docs/AUDIT.md` | Test results, what is verified, what is not. |
| `docs/UPDATING_A_PATCH.md` | How to move the model to the next patch. |
| `docs/history/` | Notes from every earlier milestone. |

Not affiliated with or endorsed by Riot Games. Game data © Riot Games.

## Releasing an update
Every change to the site gets a new entry at the top of `data/patch_notes.js` and bumps the version (0.x while in testing). The footer shows the version, the League patch the data comes from, and opens the notes.
