# Latest milestone: Role quests in the combat experiment — November 7, 2026

Use the **Role quests** link below Advanced assumptions to set the assigned role and completion state for either side, plus equipped boots. Top quest unlocks champion levels 19–20 and optionally a recently arrived Teleport shield; Mid applies 8% AP/bonus item AD and Tier 3 boots combat stats where supported. Jungle, Bot and Support completion rewards are shown accurately as progression/economy/slot benefits, without inventing combat stats. Default setups stay unchanged. See **[ROLE_QUESTS_NOTES.md](ROLE_QUESTS_NOTES.md)** for what is modeled and excluded, official references, and exact testing instructions.

**Patch notice:** Combat formulas remain a focused 26.21 snapshot, not a full 26.22 model. Quest rewards incorporate verified later-2026 adjustments; this is not an auto-updating patch-sync engine.

---

# Latest milestone: Survive, then respond — November 7, 2026

**Homepage UI unchanged.** Click the original gold insight banner, then **Survive, then respond →**. The new optional response window answers whether your selected item survives the incoming sequence *before* showing any modeled retaliation. Explore 1/2/4-second discrete basic-attack windows, or an independent single Q/R hit; inspect physical, magic, and true-damage parts. The 0/100/300 HP safety buffer is your planning filter, not a game mechanic. It uses the existing Master Yi/Garen outgoing-hit models and the four currently modeled threats; unsupported champions remain selectable but are not assigned invented damage.

**Try it:** The default Wit's End build falls to Veigar, but Maw survives and opens an estimated two-attack window. Shield unavailable and enemy follow-up stress tests still work. Details: **[RESPONSE_WINDOW_NOTES.md](RESPONSE_WINDOW_NOTES.md)**. Run `node test_response_models.js` and `python test_response_ui.py`. All previous tests, PWA, Windows launcher and standalone file are preserved.

**Data version notice (November 7, 2026):** Riot released patch 26.22 on November 4, 2026. This remains a focused **26.21** model; it is not validated for current live-game balance. The new milestone does not silently change existing champion or item formulas. See [official 26.22 notes](https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-22-notes/).

---

# Latest milestone: Sequence Reliability — November 4, 2026

**No homepage redesign.** This continuation adds an optional **Check shield reliability** popup from the original gold explanation. Compare Maw/Hexdrinker/Kaenic with conditional magic shields **prepared** versus **unavailable** and apply either condition to the original experiment. **Advanced assumptions** now offers an optional **hypothetical physical follow-up hit** (150/300/500 raw physical damage, reduced by armor), visible as the **P** timeline event. It is *not* a modeled enemy auto attack. The follow-up is skipped when the champion already fell before it. Saving/sharing stores both conditions; the default fight remains unchanged. Details and limitations: [SEQUENCE_RELIABILITY_NOTES.md](SEQUENCE_RELIABILITY_NOTES.md).

**Quick checks:** `node test_sequence_conditions.js` and `python test_sequence_ui.py`. Full champion selection, uncapped AP, Counterattack Inspector, Trade-off Lens, notebook, PWA and launcher remain. This is still a static 26.21 experiment snapshot, not a complete or current-patch-certified duel engine.

---

# Latest milestone: Trade-off Lens — November 4, 2026

**Homepage UI unchanged.** Click the existing gold insight banner, then **Compare my trade-offs**. This new optional popup connects the existing survival model to the illustrative 4-second auto-attack estimate and single-hit counterattack data. Choose **Just survive**, **Keep 100 HP**, or **Keep 300 HP**; inspect the safest modeled choice, highest modeled offense that passes that margin, and lower-cost surviving item. One-click **Test this item** returns you to the existing timeline. If no item survives, the popup explicitly refuses to suggest a saving option. See **[TRADEOFF_LENS_NOTES.md](TRADEOFF_LENS_NOTES.md)** for scope, default example, limitations, and test coverage.

**Quick checks:** `node test_tradeoff_models.js` and `python test_tradeoff_ui.py` (Playwright/Chromium required for browser test). Original engine, Counterattack Inspector, full champion selector, notebook, share codes, uncapped AP, Windows launcher, and installable PWA remain intact. This is a static, focused **26.21** model—not current-patch-certified or a complete item-build recommender.

---

# Latest milestone: Counterattack Inspector — November 4, 2026

**Approved homepage UI preserved.** The existing gold item-explanation popup now has a **"Inspect my counterattack"** button. It compares *individual outgoing hits* for Master Yi (one basic attack and one primary Alpha Strike Q hit) and Garen (basic attack, empowered Q, isolated R), showing their damage components under the same item choices. Garen R can be explored at 100%, 50%, or 25% enemy HP. These are intentionally **not** a combined rotation or a kill prediction. See [COUNTERATTACK_NOTES.md](COUNTERATTACK_NOTES.md) for models, exclusions, patch assumptions and source links.

**Quick try:** Open `Standalone_Demo.html` → click the gold insight banner → **Inspect my counterattack**. Switch to Garen with the existing champion selector to explore his true-damage ultimate. All 173 champion names remain selectable; only champion interactions with known models return numbers. **Tests:** `node test_offense_models.js` and `python test_offense_ui.py` (requires Playwright/Chromium). Other existing regression tests remain included.

---

# Latest milestone: modular ability engine — November 4, 2026

**Original homepage design preserved.** Four opponents now have focused event models: Veigar, Annie, Lux and **Ahri**. Ahri Q has a separate magic outbound and true-damage return event, W assumes all three projectiles connect, and R represents one cast. The engine now supports typed hit events via `ability_models.js`, with per-champion formulas isolated from the generic simulator. Both champion selectors still include all 173 champions; unsupported matchups remain clearly gated. Master Yi and Garen are the two offline player models; additional player base stats may load from version-pinned Riot data. See [ABILITY_ENGINE_NOTES.md](ABILITY_ENGINE_NOTES.md) for formulas, limits, architecture and test instructions.

**Quickstart:** Open `Standalone_Demo.html`, or run `python -m http.server 8000` from this folder and open `http://localhost:8000`. The original UI, PWA, Windows launcher, Threat Window, Decision Evidence, notebook and uncapped AP remain intact.

**Regenerate the standalone HTML:** `python build_standalone.py`. **Tests:** `node test_ability_models.js` followed by the `test_engine.js`, `test_discovery.js`, `test_decision.js`, `test_encounters.js`, `test_champions.js`, and `test_full_roster.js` files. With Chromium/Playwright installed, run `python test_modular_ui.py`.

---

# New milestone: all 173 champions selectable (Nov 3, 2026)

See **[FULL_ROSTER_NOTES.md](FULL_ROSTER_NOTES.md)** for exact scope, Data Dragon behavior, tests and remaining limitations. The original UI is preserved. Selection is not the same as full combat simulation.

# Historical milestone: Champion selection — November 3, 2026

**Click either champion's portrait or name in the existing encounter bar.** The small ⌄ marks both selectors. Your champion can be **Master Yi or Garen**; the enemy can be **Veigar, Annie or Lux**. These are the **six supported pairings** in the focused combat model, not the full League champion roster. We have deliberately not faked ability formulas for unimplemented champions.

The existing original three-panel UI, Decision Evidence, Threat Window, 12 modeled items, notebook, sharing, uncapped AP, PWA files and Windows launcher remain. Only the small chevron cues were added to the original encounter header. Selecting a new champion preserves items and AP and recalculates the encounter. Saving/sharing preserves both champion choices. The PWA cache is now **network-first for site code**, with a bumped version to reduce stale installed copies.

**Coverage:** Master Yi uses his original survival and basic-attack estimates. Garen uses his correct level-based HP/MR/armor/AD/attack speed with **no Courage, regeneration, or active spell effects modeled**. Veigar and Annie retain their earlier focused Q/W/R models. Lux models direct **Q, E detonation, R** damage. Lux's W is a shield and isn't represented as a damaging event; passive Illumination, immobilization, and item/rune procs are excluded. This is still a patch-labeled **26.21** experimental model and not a guaranteed fight predictor. See `CHAMPION_SELECTION_NOTES.md` for formulas and exclusions.

**Run tests:** `node test_engine.js && node test_discovery.js && node test_decision.js && node test_encounters.js && node test_champions.js`, followed by `python test_champion_ui.py`. Playwright/Chromium are needed for UI tests; the standalone HTML works without a server, but installation requires localhost or HTTPS.

# Previous milestone: Uncapped AP + second focused encounter

Originally only Veigar and Annie were available, with AP uncapped. That milestone is documented in `UNCAPPED_AP_ENCOUNTER_NOTES.md`; the latest champion selector adds Garen and Lux without changing the layout.

# League Build Lab — The Experiment

**A standalone, installable, experiment-first League of Legends companion prototype.**

The page opens into a real pre-configured Master Yi vs Veigar survival-breakpoint experiment. It is *not* a generic damage calculator with unverified data for every champion.

## Open it

- Easiest: open `Standalone_Demo.html` from the provided separate download (runs directly in Chrome, Edge or Opera). The HTML version includes the same full UI, CSS and calculation engine.
- Source version: start a local server from this folder: `python -m http.server 8000` then visit `http://localhost:8000`. Chrome/Edge may offer **Install app** in the address bar or browser menu (the site contains a web manifest and service worker).
- To share across computers without public hosting: **Share experiment → Copy experiment code**, then **Notes → Import a friend's experiment** on the other computer. Once hosted on HTTPS, direct configuration links are supported.

## What actually works

- Eight supported pairings: Master Yi or Garen against Veigar, Annie, Lux or Ahri, with togglable modeled spell events and adjustable ranks. Ahri Q contributes separate magic and true-damage events. Original default is Master Yi vs Veigar.
- HP/MR/AD growth, user level 1–18 (19–20 after completing Top quest), starting HP %, total enemy AP, and correct level caps / legal default skill plans.
- Magic mitigation, true-damage events, Veigar Q/W/AP scalings and R increasing with missing HP.
- Model coverage for the focused item set: Doran's Helm, Maw, Wit's End, Kaenic Rookern, Force of Nature (without stacks), Hexdrinker and basic components.
- One-time Lifeline and Kaenic shields, optional Yi initial Meditate damage reduction on one spell event. Shield readiness can now be toggled, and an optional user-specified raw physical hit can be appended after the spell events.
- Side-by-side survival outcomes, selectable spell events, visual HP timeline, minimum flat MR survival breakpoint.
- Three discovery objectives: survival, 4-second auto damage estimate, budget.
- **Focus view** hides the intro so game-time checks start immediately with the experiment.
- Item testing, search, save / load / delete experiment, share / import scenario code.
- Offline use after initial installation via PWA. Champion/item images are optional and fetched from Riot Data Dragon when available; fallback visuals exist.

## Important limitations

- **This is a focused prototype, not a universally accurate League combat simulator.** Only the explicitly listed champions and direct-hit abilities are modeled; there is no full-roster simulation yet. Full item catalog is not included: the prototype offers 12 targeted, labeled item cases.
- The Veigar enemy AP field represents **total AP**; items that alter spell damage directly are not modeled. Actual shields, MR modifiers and buffs other than those explicitly listed are not simulated.
- W's hit, Q's hit and R's hit occur in a deterministic order. Real players may miss or dodge abilities, use crowd control or counterplay, gain healing, and interact with numerous unmodeled effects.
- Calculated “survives” means positive HP **after the selected hit sequence** (including any optional hypothetical follow-up), not that a player wins a fight.
- For Master Yi, an illustrative 4-second auto-attack sample includes ordinary attacks, rank-based Wuju true damage and Wit's End on-hit, and an estimate for Highlander attack speed. It **does not** model full attack animations, Double Strike, Alpha Strike, lifesteal, critical strikes or item proc chains. It is not a full time-to-kill simulation.
- Force of Nature is evaluated at 0 Steadfast stacks. When the shield-readiness condition is **prepared**, Kaenic is treated as having its shield ready and Maw/Hexdrinker Lifeline is available. Readiness can now be changed in Advanced assumptions or through the Shield Reliability popup; actual cooldowns/recharge durations are not modeled.
- Game data is a static **patch 26.21 snapshot**, not a claim of current patch correctness. There is **no automatic patch updater yet**.
- It is an independent product, not endorsed or sponsored by Riot Games.

## Technical structure

- `index.html`: semantic markup, accessible controls, navigation and preview.
- `style.css`: responsive Dark Fantasy design, high contrast, reduced motion support.
- `ability_models.js`: modular, patch-labeled enemy spell profiles with typed hit events.
- `engine.js`: testable deterministic scenario calculator and damage-type resolution.
- `app.js`: reactive UI state, local saves, item exploration, share codes and timelines.
- `test_engine.js`: numerical consistency and scenario tests (`node test_engine.js`).
- `test_ui.py`: Playwright browser journey test (for development).
- `manifest.webmanifest`, `sw.js`, `icon.svg`: app installation assets.

## Data references

- https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-21-notes/
- https://wiki.leagueoflegends.com/en-us/Veigar
- https://wiki.leagueoflegends.com/en-us/Master_Yi
- https://wiki.leagueoflegends.com/en-us/Maw_of_Malmortius
- https://wiki.leagueoflegends.com/en-us/Kaenic_Rookern
- https://wiki.leagueoflegends.com/en-us/Wit%27s_End
- https://wiki.leagueoflegends.com/en-us/Hexdrinker
- https://wiki.leagueoflegends.com/en-us/Doran%27s_Helm


## Continuation: original UI restored + discoveries kept (Nov 2, 2026)

The **original three-column interface and its markup remain unchanged**. The optional Threat Window was moved into a popup instead of being added to the main page.

- Click the **gold insight banner** between the item outcome and the damage timeline (or focus it and press Enter) for **Why did the item change the fight?**
- This decision explanation compares current vs test item stats, actual per-spell damage, modeled shield absorption, gold difference and the illustrative auto-attack tradeoff. It uses the existing focused engine rather than claiming a complete fight simulation.
- Click the original **Why this number?** link in the Survival Breakpoint card, then **Explore AP threat window**. You can also reach the window from the item explanation.
- The Threat Window shows every contiguous modeled outcome band across Veigar AP (5-AP increments). Click a band, a survival-window row, or **Try a survival window** to change Veigar AP and inspect it in the **original** timeline. Shield-trigger behavior may create non-monotonic outcome bands.
- Both new experiences stay hidden until opened, so the original layout is unchanged. The original PWA, Windows launcher, notebook, share codes, items and calculation formulas remain in place.

**Historical note:** AP bands are sampled, not exact boundaries. The old Lifeline breakpoint issue described in this November 2 milestone was corrected in the subsequent Uncapped AP milestone. Very high AP values still use coarse approximate ranges.

**Tests:** `node test_engine.js`, `node test_discovery.js`, and (in a Linux dev environment with Playwright + Chromium) `python test_discovery_ui.py`. The last test compares a fresh browser rendering of the original ZIP with this version, checking for pixel-identical desktop initial UI, modal interaction and mobile layout.

## Next engineering milestone

Move from a trusted single-matchup engine to modular champion ability definitions and a verified full item/rune database, after automated tests can catch patch-level changes. Extend the experiment search only for mechanics whose supported scope is understood. Build confidence, not fabricated precision.


## Continuation: decision evidence — November 3, 2026

The **original three-column home page is unchanged**. The optional gold insight banner still opens a popup, now with stronger evidence behind every comparison.

- **A defensible result:** Identifies whether the alternative saves the scenario, loses survival, or leaves both choices alive/dead. It does not claim a universal best build.
- **Numerical explanation:** Final HP difference is reconciled to starting-HP difference plus the total incoming damage avoided across selected spells. Each event shows actual HP lost and shield absorption for both item choices.
- **Shield dependence check:** Maw, Hexdrinker and Kaenic are re-simulated with the item's shield disabled but with its other stats unchanged. This determines whether a modeled shield is *actually decisive* for survival. Veigar's ultimate is recomputed based on changed missing HP; do not equate net survival benefit with raw shield absorption.
- **One-click counterfactuals:** From the gold insight popup choose "If Q/W/R misses". All other conditions and both items remain the same; the main timeline updates instantly. The original spell toggles and Reset continue to work.
- **Actual tradeoffs:** The popup shows item cost difference and the existing **illustrative** 4-second attack sample. This is not full DPS or live item-buy advice.
- **Threat Window**, Notebook, Share, PWA and Windows launcher remain unchanged. No new large panel was added.

The sample engine now supports an **optional** `simulate(state, itemId, {shields:false})` counterfactual mode; default calculations are unchanged. The pure `explainDecision(state)` API returns the analysis used by the popup. There are no new item definitions, patch upgrades, or unverified formulas.

### Check the new behavior

1. Open the demo; keep Wit's End vs Maw at 610 AP, all hits enabled.
2. Click the existing gold insight banner. The report explains the damage swing and why Maw's Lifeline is decisive under this model.
3. In **What if a spell misses?**, click **If W misses**. The original Q/R timeline and survival outcomes update, without moving the main layout.
4. Reset the experiment. Try **Hexdrinker** or **Kaenic Rookern** and open the insight banner again to compare their shield dependence.
5. Use **Explore AP turning points** for the original Threat Window.

### Tests

```bash
node test_engine.js
node test_discovery.js
node test_decision.js
python test_discovery_ui.py  # Playwright + Chromium development environment
```

Known limitation retained: the old **extra flat MR breakpoint** can incorrectly omit Lifeline when Maw/Hexdrinker is the current (base) item. This milestone deliberately does not modify that search. The decision-evidence shield replay is separate from the buggy breakpoint search.


## Role Quest Audit (November 7, 2026)

See `QUEST_AUDIT_NOTES.md` for mid-only boots selection, quest state transitions, outgoing magic-penetration fixes, and modeling limits. Run `node test_role_quest_audit.js` and `python test_role_quest_audit_ui.py` before releases.

## Build inventory context (30 November 2026)

Open **Build inventory · Optional** under Fight Conditions. This adds up to five
shared item slots to the main **current item vs experimental item** branch.
Both outcomes use exactly the same shared inventory, while the item being
compared occupies the sixth slot. Empty slots keep the original default
experiment exactly as before.

- Standard builds have **six total slots, including boots**. Non-Mid roles
  choose ordinary boots in one shared slot. Mid role-quest Tier 2 boots are
  selected in **Role quests** and occupy one of the six slots; the inventory
  reserves a slot to prevent an unintended seventh item.
- Completing the **Bot quest** unlocks a **separate seventh, boots-only slot**.
  Before quest completion this slot is unavailable, and boots must occupy
  a normal slot. Boots never add a second shield or a made-up passive.
- Shared item stats and the limited modeled Wit's End on-hit, Kaenic shield,
  Maw/Hexdrinker single Lifeline effect are included in incoming and outgoing
  experiments. Unique items and boots cannot be duplicated. Lifeline effects
  are not stacked.
- Build context is stored in the notebook, in the last local experiment, and
  in share codes. Old save codes without inventory fields remain supported.

**Accuracy note:** This is a **build-capacity and limited-stat engine**, not
all of League's items or all of their passives. The original **12 item
profiles** are still the only locally modeled choices, and some of their
passives remain excluded. The core formulas and item figures stay pinned
to **26.21**; as of 30 November 2026 the live patch is **26.23**. Riot Data
Dragon is appropriate for a later full patch-verified catalog import, but
we do not silently mix a new item's 26.23 text/stats into old 26.21 damage
calculations. Enemy inventories, full item actives, stacks, healing, crit,
and all ability interactions need separate audited work.

Validation:
`node test_inventory_context.js`, `python test_inventory_ui.py`,
`node test_role_quest_audit.js`, and the existing regression suites.
