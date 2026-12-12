# League Build Lab — Decision Evidence milestone

## UI preservation

- `index.html` is byte-identical to the original user-provided Experiment Website ZIP.
- All original CSS is untouched; only popup-specific CSS is appended.
- Main page before modal: pixel-identical at 1366 × 900 in headless Chromium with assets blocked identically.
- No new homepage panels, nav options or gold-budget controls.

## What was added

1. Pure `explainDecision(state)` reading the existing scenario engine, with reconciled per-spell HP contribution, largest differing hit, and item outcome classification.
2. Optional `shields:false` replay; holds all item stats and cast choices constant, recomputes R missing-HP damage, and reports whether the conditional shield itself flips survival.
3. Q/W/R-missing trial buttons inside existing gold insight popup. These apply the chosen trial to the original timeline.
4. Better explicit uncertainty: sourced modeled mechanics only; auto-attack tradeoff is illustrative, AP Threat Window sampled, and result is not a win prediction.
5. Bumped service worker cache name for installed app refresh.

## Verified in this milestone

- `node test_engine.js`: 18 original checks.
- `node test_discovery.js`: 12 original threat-window checks plus exhaustive AP band coverage.
- `node test_decision.js`: 225 decision evidence checks across 12 scenario variants.
- `python test_discovery_ui.py`: exact original main-page desktop screenshot, new popup, shield narrative, one-click W miss, Threat Window navigation, keyboard access, mobile overflow, no page JS errors.
- JS `node --check` on engine.js and app.js.

## Not done

- Patch sync or external live verification (uses existing fixed 26.21 data set).
- The previously noted Lifeline bug in the **extra MR breakpoint**. Its output still needs correction.
- Champion-generalized abilities, full item/rune passives, actual fight-time simulation, opponent inventory or true live match forecasting.

## Design rule

Preserve the approved main UI. Future discoveries should deepen existing interactions, not add new dashboard panels without user approval.
